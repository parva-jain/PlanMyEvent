import { sql } from 'drizzle-orm';

import type { Database } from '../client.js';
import type { DrizzleTx } from '../runtime.js';
import { todayIn } from './clock.js';
import { idsFor, type SeedContext } from './event-shell.js';
import { deleteEvents } from './reset.js';
import { seedDemoUsers, type DemoUserKey } from './users.js';
import { seedWedding, type WeddingSummary } from './wedding.js';
import { seedDevfest, type DevfestSummary } from './devfest.js';
import type { SeedStorage } from './storage.js';
import { media } from '../schema/media.js';
import { inArray } from 'drizzle-orm';

export interface SeedOptions {
  /** Local date the demo dates are relative to (YYYY-MM-DD); defaults to today in India. */
  today?: string;
  /** DEMO_EMAIL_BASE, already validated. */
  emailBase?: string;
  /** Keeps test runs apart from the real demo data; empty for the real seed. */
  namespace?: string;
  /** INVITATION_LINK_KEY, so seeded invitation links open in the app. */
  linkKey: string;
  now?: Date;
  /** Where the demo photos go; null skips the gallery (and leaves old files alone). */
  storage?: SeedStorage | null;
}

export interface SeedSummary {
  users: Record<DemoUserKey, string>;
  wedding: WeddingSummary;
  devfest: DevfestSummary;
}

/** The demo events' ids, so a re-run can remove them first. */
export function demoEventIds(namespace = ''): string[] {
  return [idsFor('wedding', namespace)('event'), idsFor('devfest', namespace)('event')];
}

/**
 * Writes the whole demo in one transaction: it all lands, or nothing does. The demo events are
 * removed and written again, so a re-run resets them to the seeded state.
 */
export async function runSeed(db: Database, opts: SeedOptions): Promise<SeedSummary> {
  const namespace = opts.namespace ?? '';
  const now = opts.now ?? new Date();
  const today = opts.today ?? todayIn('Asia/Kolkata', now);
  return db.transaction(async (tx) => {
    // A big write: lift the pool's 5 s statement timeout for this transaction only.
    await tx.execute(sql.raw('set local statement_timeout = 60000'));
    const storage = opts.storage ?? null;
    if (storage) await removeDemoFiles(tx, storage, demoEventIds(namespace));
    await deleteEvents(tx, demoEventIds(namespace));
    const seeded = await seedDemoUsers(tx, { emailBase: opts.emailBase, namespace });
    const ctx: SeedContext = { tx, namespace, now, linkKey: opts.linkKey };
    const wedding = await seedWedding(ctx, seeded, today);
    const devfest = await seedDevfest(ctx, seeded, today, storage);
    const users = Object.fromEntries(
      Object.entries(seeded).map(([key, user]) => [key, user.email]),
    ) as Record<DemoUserKey, string>;
    return { users, wedding, devfest };
  });
}

/**
 * Files of every photo in the demo events, the seeded ones and any uploaded since, so a reset
 * doesn't leave them behind in storage. Best effort: a failure only leaves files behind.
 */
async function removeDemoFiles(tx: DrizzleTx, storage: SeedStorage, eventIds: string[]) {
  const rows = await tx
    .select({ bucket: media.bucket, storageKey: media.storageKey, variants: media.variants })
    .from(media)
    .where(inArray(media.eventId, eventIds));
  for (const bucket of ['public', 'private'] as const) {
    const keys = rows
      .filter((row) => row.bucket === bucket)
      .flatMap((row) => [row.storageKey, ...Object.values(row.variants as Record<string, string>)]);
    if (!keys.length) continue;
    try {
      await storage.remove(bucket, keys);
    } catch (error) {
      console.warn(`Old demo files not removed: ${(error as Error).message}`);
    }
  }
}
