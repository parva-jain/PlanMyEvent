import { eq, inArray } from 'drizzle-orm';
import { afterAll, describe, expect, it, vi } from 'vitest';

import { users } from '../schema/auth.js';
import { workspaces } from '../schema/workspaces.js';
import { connectTestDb, deleteTestUser } from '../testing/test-db.js';
import { newId } from '../uuid.js';
import { demoEmail } from './emails.js';
import { deleteEvents, deleteSeededUsers } from './reset.js';
import { demoEventIds, runSeed } from './run.js';
import { DEMO_USERS } from './users.js';

// A whole seed is a few thousand rows: seconds when every package's tests share the database.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { pool, db } = connectTestDb();
const namespace = newId();
const base = (tag: string) => `seed-${tag}-${namespace}@example.com`;
const created = new Set<string>();
const linkKey = 'test-invitation-link-key-at-least-32-chars';
const namespaces = [namespace];

async function userIds(emails: string[]) {
  const rows = await db
    .select({ id: users.id, email: users.email, verified: users.emailVerified })
    .from(users)
    .where(inArray(users.email, emails));
  rows.forEach((row) => created.add(row.id));
  return rows;
}

afterAll(async () => {
  await deleteEvents(
    db,
    namespaces.flatMap((ns) => demoEventIds(ns)),
  );
  for (const ns of namespaces) await deleteSeededUsers(db, ns);
  for (const id of created) await deleteTestUser(db, id);
  await pool.end();
});

describe('runSeed: demo users', () => {
  it('creates six verified users, each with a personal workspace, and is safe to run again', async () => {
    const first = await runSeed(db, { emailBase: base('a'), namespace, linkKey });
    const emails = DEMO_USERS.map(({ key }) => demoEmail(key, base('a')));
    expect(Object.values(first.users).sort()).toEqual([...emails].sort());

    const rows = await userIds(emails);
    expect(rows).toHaveLength(6);
    expect(rows.every((row) => row.verified)).toBe(true);
    const owned = await db
      .select()
      .from(workspaces)
      .where(
        inArray(
          workspaces.ownerUserId,
          rows.map((row) => row.id),
        ),
      );
    expect(owned).toHaveLength(6);

    await runSeed(db, { emailBase: base('a'), namespace, linkKey });
    const again = await userIds(emails);
    expect(again.map((row) => row.id).sort()).toEqual(rows.map((row) => row.id).sort());
    const ownedAgain = await db
      .select()
      .from(workspaces)
      .where(
        inArray(
          workspaces.ownerUserId,
          rows.map((row) => row.id),
        ),
      );
    expect(ownedAgain).toHaveLength(6);
  });

  it('moves the same users to a new DEMO_EMAIL_BASE', async () => {
    const before = await userIds(DEMO_USERS.map(({ key }) => demoEmail(key, base('a'))));
    await runSeed(db, { emailBase: base('b'), namespace, linkKey });
    const after = await userIds(DEMO_USERS.map(({ key }) => demoEmail(key, base('b'))));
    expect(after.map((row) => row.id).sort()).toEqual(before.map((row) => row.id).sort());
  });

  it('reuses an account someone already signed up with a demo email', async () => {
    const otherNamespace = newId();
    namespaces.push(otherNamespace);
    const email = demoEmail('priya', base('c'));
    const signedUp = newId();
    created.add(signedUp);
    await db.insert(users).values({ id: signedUp, email, name: 'Signed up first' });

    await runSeed(db, { emailBase: base('c'), namespace: otherNamespace, linkKey });
    await userIds(DEMO_USERS.map(({ key }) => demoEmail(key, base('c'))));

    const [priya] = await db.select().from(users).where(eq(users.email, email));
    expect(priya?.id).toBe(signedUp);
    expect(priya?.name).toBe('Priya Sharma');
    const owned = await db.select().from(workspaces).where(eq(workspaces.ownerUserId, signedUp));
    expect(owned).toHaveLength(1);
  });
});
