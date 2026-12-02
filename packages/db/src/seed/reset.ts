import { sql } from 'drizzle-orm';

import type { Database } from '../client.js';
import type { DrizzleTx } from '../runtime.js';

/** Event-owned tables, children first (foreign keys), for removing whole events. */
export const EVENT_TABLES = [
  'notifications',
  'activity_log',
  'task_assignees',
  'tasks',
  'expenses',
  'media',
  'budget_categories',
  'attendance',
  'invitation_sub_events',
  'invitations',
  'contacts',
  'households',
  'role_assignment_scopes',
  'role_assignments',
  'member_invites',
  'members',
  'roles',
  'sub_events',
  'venues',
  'event_modules',
  'outbox',
] as const;

/**
 * Removes events and everything in them, for re-seeding the demo and for tests. Hard delete:
 * the seed owns these events outright.
 */
export async function deleteEvents(db: Database | DrizzleTx, eventIds: string[]): Promise<void> {
  if (!eventIds.length) return;
  const ids = sql.join(
    eventIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  // Households and contacts point at each other; break the circle first.
  await db.execute(sql`update households set primary_contact_id = null where event_id in (${ids})`);
  for (const table of EVENT_TABLES) {
    await db.execute(sql`delete from ${sql.identifier(table)} where event_id in (${ids})`);
  }
  await db.execute(sql`delete from events where id in (${ids})`);
}

/** Test runs only: the users a namespaced seed made (their emails carry the namespace). */
export async function deleteSeededUsers(db: Database, namespace: string): Promise<void> {
  if (!namespace) throw new Error('Only namespaced (test) users can be removed');
  const pattern = `%${namespace}%`;
  await db.execute(
    sql`delete from workspaces where owner_user_id in (select id from users where email like ${pattern})`,
  );
  await db.execute(sql`delete from users where email like ${pattern}`);
}
