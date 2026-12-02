import type { Database } from '../client.js';
import { seedDemoUsers, type DemoUserKey } from './users.js';

export interface SeedOptions {
  /** Local date the demo dates are relative to (YYYY-MM-DD); defaults to today in India. */
  today?: string;
  /** DEMO_EMAIL_BASE, already validated. */
  emailBase?: string;
  /** Keeps test runs apart from the real demo data; empty for the real seed. */
  namespace?: string;
}

export interface SeedSummary {
  users: Record<DemoUserKey, string>;
}

/** Writes the whole demo in one transaction: it all lands, or nothing does. */
export async function runSeed(db: Database, opts: SeedOptions = {}): Promise<SeedSummary> {
  return db.transaction(async (tx) => {
    const seeded = await seedDemoUsers(tx, opts);
    const users = Object.fromEntries(
      Object.entries(seeded).map(([key, user]) => [key, user.email]),
    ) as Record<DemoUserKey, string>;
    return { users };
  });
}
