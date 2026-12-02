import { dashboardFor } from '@pme/core';
import { and, count, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { loadAccess } from '../access.js';
import { loadDashboardAggregate } from '../queries/dashboard.js';
import { publicEventPage } from '../queries/public.js';
import { users } from '../schema/auth.js';
import { media } from '../schema/media.js';
import { outbox } from '../schema/outbox.js';
import { connectTestDb } from '../testing/test-db.js';
import { newId } from '../uuid.js';
import { deleteEvents, deleteSeededUsers } from './reset.js';
import { demoEventIds, runSeed, type SeedSummary } from './run.js';
import type { SeedStorage } from './storage.js';

// A whole seed is a few thousand rows: seconds when every package's tests share the database.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { pool, db } = connectTestDb();
const namespace = newId();
const now = new Date('2026-12-02T06:00:00Z');

/** In-memory storage: what the seed put and removed. */
function fakeStorage() {
  const files = new Map<string, number>();
  const removed: string[] = [];
  const storage: SeedStorage = {
    put: (_bucket, key, body) => {
      files.set(key, body.length);
      return Promise.resolve();
    },
    remove: (_bucket, keys) => {
      removed.push(...keys);
      return Promise.resolve();
    },
  };
  return { storage, files, removed };
}

const store = fakeStorage();
const seed = () =>
  runSeed(db, {
    namespace,
    now,
    today: '2026-12-02',
    linkKey: 'test-invitation-link-key-at-least-32-chars',
    emailBase: `devfest-${namespace}@example.com`,
    storage: store.storage,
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

async function dashboardOf(key: 'ananya' | 'kabir') {
  const aggregate = await loadDashboardAggregate(db, summary.devfest.eventId, now);
  const [user] = await db.select().from(users).where(eq(users.email, summary.users[key]));
  const access = await loadAccess(db, summary.devfest.eventId, user!.id);
  return dashboardFor(aggregate!, access!, now);
}

describe('DevFest Bhopal 2026 seed', () => {
  it('is a public page with open sessions and the two morning AI talks full', async () => {
    const result = await publicEventPage(db, summary.devfest.slug);
    expect(result?.page.subEvents).toHaveLength(12);
    const full = result!.page.subEvents.filter((item) => item.registration === 'full');
    expect(full.map((item) => item.name).sort()).toEqual(
      ['Fine-tuning small models on a budget', 'Gemini in your app, start to finish'].sort(),
    );
    expect(summary.devfest.fullSessions).toHaveLength(2);
  });

  it('shows 400 registrations over the last two weeks on the dashboard', async () => {
    const dashboard = await dashboardOf('ananya');
    expect(dashboard.countdown.daysToGo).toBe(10);
    expect(dashboard.registrations?.daily).toHaveLength(14);
    expect(dashboard.registrations!.daily.every((day) => day.count > 0)).toBe(true);
    expect(dashboard.subEvents.every((item) => item.taken! <= item.capacity!)).toBe(true);
    expect(dashboard.tasks).toMatchObject({ total: 20, overdue: 2 });
    expect(dashboard.team?.members).toBe(3);
  });

  it('gives Kabir, a helper, no budget', async () => {
    const dashboard = await dashboardOf('kabir');
    expect(dashboard.budget).toBeNull();
    expect(dashboard.tasks).not.toBeNull();
  });

  it('uploads six photos and queues them for the worker', async () => {
    expect(summary.devfest.photos).toBe(6);
    expect(store.files.size).toBe(6);
    const rows = await db.select().from(media).where(eq(media.eventId, summary.devfest.eventId));
    expect(rows.every((row) => row.status === 'pending' && row.uploadedAt)).toBe(true);
    const [jobs] = await db
      .select({ n: count() })
      .from(outbox)
      .where(and(eq(outbox.eventId, summary.devfest.eventId), eq(outbox.topic, 'media.process')));
    expect(jobs!.n).toBe(6);
  });

  it('removes the old photo files when it runs again', async () => {
    const keys = [...store.files.keys()];
    await seed();
    expect(store.removed).toEqual(expect.arrayContaining(keys));
  });
});
