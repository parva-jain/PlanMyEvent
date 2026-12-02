import { personalWorkspaceName } from '@pme/core';
import { and, eq } from 'drizzle-orm';

import type { DrizzleTx } from '../runtime.js';
import { users } from '../schema/auth.js';
import { workspaces } from '../schema/workspaces.js';
import { demoEmail } from './emails.js';
import { seedId } from './ids.js';

export const DEMO_USERS = [
  { key: 'priya', name: 'Priya Sharma' }, // owns Sharma Wedding
  { key: 'rahul', name: 'Rahul Sharma' }, // family, co-organiser
  { key: 'meena', name: 'Meena Iyer' }, // card distributor
  { key: 'arjun', name: 'Arjun Mehta' }, // helper scoped to one sub-event
  { key: 'ananya', name: 'Ananya Verma' }, // owns DevFest Bhopal 2026
  { key: 'kabir', name: 'Kabir Khan' }, // DevFest volunteer
] as const;

export type DemoUserKey = (typeof DEMO_USERS)[number]['key'];

export interface SeededUser {
  userId: string;
  workspaceId: string;
  email: string;
}

export type SeededUsers = Record<DemoUserKey, SeededUser>;

/**
 * The demo users and their personal workspaces. A user who already signed in with a demo
 * email keeps their account (Better Auth gave it a random id); otherwise the fixed id is used,
 * and a changed DEMO_EMAIL_BASE moves that user to the new address.
 */
export async function seedDemoUsers(
  tx: DrizzleTx,
  opts: { emailBase?: string; namespace?: string },
): Promise<SeededUsers> {
  const seeded = {} as SeededUsers;
  for (const { key, name } of DEMO_USERS) {
    seeded[key] = await upsertUser(tx, {
      key,
      name,
      email: demoEmail(key, opts.emailBase),
      namespace: opts.namespace,
    });
  }
  return seeded;
}

/** One seeded user and their personal workspace; see seedDemoUsers. */
export async function upsertUser(
  tx: DrizzleTx,
  input: { key: string; name: string; email: string; namespace?: string },
): Promise<SeededUser> {
  const { key, name, email, namespace } = input;
  const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, email));
  let userId: string;
  if (existing) {
    userId = existing.id;
    await tx
      .update(users)
      .set({ name, emailVerified: true, deletedAt: null })
      .where(eq(users.id, userId));
  } else {
    userId = seedId(`user:${key}`, namespace);
    await tx
      .insert(users)
      .values({ id: userId, email, name, emailVerified: true })
      .onConflictDoUpdate({
        target: users.id,
        set: { email, name, emailVerified: true, deletedAt: null, updatedAt: new Date() },
      });
  }
  return { userId, email, workspaceId: await personalWorkspace(tx, userId, name, key, namespace) };
}

async function personalWorkspace(
  tx: DrizzleTx,
  userId: string,
  name: string,
  key: string,
  namespace?: string,
): Promise<string> {
  const [found] = await tx
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(and(eq(workspaces.ownerUserId, userId), eq(workspaces.isPersonal, true)));
  if (found) return found.id;
  const id = seedId(`workspace:${key}`, namespace);
  await tx
    .insert(workspaces)
    .values({ id, ownerUserId: userId, name: personalWorkspaceName(name) });
  return id;
}
