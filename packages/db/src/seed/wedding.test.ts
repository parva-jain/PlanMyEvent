import { dashboardFor } from '@pme/core';
import { and, count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadAccess } from '../access.js';
import { hashLinkToken, invitationToken } from '../invitation-links.js';
import { loadDashboardAggregate } from '../queries/dashboard.js';
import { invitations } from '../schema/invitations.js';
import { tasks } from '../schema/tasks.js';
import { connectTestDb } from '../testing/test-db.js';
import { newId } from '../uuid.js';
import { deleteEvents, deleteSeededUsers } from './reset.js';
import { demoEventIds, runSeed, type SeedSummary } from './run.js';

// A whole seed is a few thousand rows: seconds when every package's tests share the database.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { pool, db } = connectTestDb();
const namespace = newId();
const linkKey = 'test-invitation-link-key-at-least-32-chars';
const now = new Date('2026-12-02T06:00:00Z');
const seed = () =>
  runSeed(db, {
    namespace,
    linkKey,
    now,
    today: '2026-12-02',
    emailBase: `wedding-${namespace}@example.com`,
  });
let summary: SeedSummary;

beforeAll(async () => {
  summary = await seed();
});

afterAll(async () => {
  await deleteEvents(db, demoEventIds(namespace));
  await deleteSeededUsers(db, namespace);
  await pool.end();
});

async function dashboardOf(userEmailKey: string) {
  const aggregate = await loadDashboardAggregate(db, summary.wedding.eventId, now);
  const [user] = (
    await db.execute<{ id: string }>(
      `select id from users where email = '${summary.users[userEmailKey as 'priya']}'`,
    )
  ).rows;
  const access = await loadAccess(db, summary.wedding.eventId, user!.id);
  return dashboardFor(aggregate!, access!, now);
}

describe('Sharma Wedding seed', () => {
  it('reads as a wedding 18 days away with work to chase', async () => {
    const dashboard = await dashboardOf('priya');
    expect(dashboard.countdown.daysToGo).toBe(18);
    expect(dashboard.countdown.nextSubEvent?.name).toBe('Haldi');
    expect(dashboard.tasks).toMatchObject({ total: 36, overdue: 3, dueThisWeek: 5 });
    expect(dashboard.budget?.paymentsDue.count).toBe(4);
    expect(dashboard.budget?.categories).toHaveLength(12);
    expect(dashboard.team?.members).toBe(7);
    expect(dashboard.invitations?.total).toBe(120);
    expect(dashboard.invitations?.notSent).toBeGreaterThan(0);
  });

  it('has the mehendi nearly full, so it needs attention', async () => {
    const dashboard = await dashboardOf('priya');
    const mehendi = dashboard.subEvents.find((item) => item.name === 'Mehendi')!;
    expect(mehendi.taken! / mehendi.capacity!).toBeGreaterThanOrEqual(0.9);
    expect(mehendi.taken!).toBeLessThanOrEqual(mehendi.capacity!);
  });

  it('limits Arjun to the sangeet and Meena to guests', async () => {
    const arjun = await dashboardOf('arjun');
    expect(arjun.subEvents.map((item) => item.name)).toEqual(['Sangeet']);
    expect(arjun.budget).toBeNull();
    const meena = await dashboardOf('meena');
    expect(meena.budget).toBeNull();
    expect(meena.invitations?.total).toBe(120);
  });

  it('stores invitation links derived from the link key', async () => {
    const [invitation] = await db
      .select()
      .from(invitations)
      .where(eq(invitations.eventId, summary.wedding.eventId))
      .limit(1);
    const token = invitationToken(linkKey, invitation!.id, 1);
    expect(invitation!.tokenHash.equals(hashLinkToken(token))).toBe(true);
  });

  it('resets changes when it runs again', async () => {
    const eventId = summary.wedding.eventId;
    await db.update(tasks).set({ title: 'Changed by someone' }).where(eq(tasks.eventId, eventId));
    await seed();
    const [changed] = await db
      .select({ n: count() })
      .from(tasks)
      .where(and(eq(tasks.eventId, eventId), eq(tasks.title, 'Changed by someone')));
    expect(changed!.n).toBe(0);
    const [all] = await db.select({ n: count() }).from(tasks).where(eq(tasks.eventId, eventId));
    expect(all!.n).toBe(40);
  });
});
