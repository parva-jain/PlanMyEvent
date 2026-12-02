import { jobId, mediaKey, positionBetween } from '@pme/contracts';
import { EVENT_TEMPLATES } from '@pme/core';

import { hashLinkToken, invitationToken } from '../invitation-links.js';
import { budgetCategories, expenses } from '../schema/budget.js';
import { subEvents, venues } from '../schema/events.js';
import { contacts } from '../schema/guests.js';
import { attendance, invitations, invitationSubEvents } from '../schema/invitations.js';
import { media } from '../schema/media.js';
import { outbox } from '../schema/outbox.js';
import { tasks, taskAssignees } from '../schema/tasks.js';
import { createSeedClock } from './clock.js';
import { DEMO_DOMAIN } from './emails.js';
import {
  daysAgo,
  demoSlug,
  idsFor,
  insertActivity,
  insertEvent,
  insertMembers,
  insertNotifications,
  insertRoles,
  type ActivitySpec,
  type SeedContext,
} from './event-shell.js';
import { renderStagePhoto } from './photos.js';
import { createRandom } from './random.js';
import type { SeedStorage } from './storage.js';
import { upsertUser, type SeededUsers } from './users.js';

const TIME_ZONE = 'Asia/Kolkata';
/** DevFest is this many days after the seed runs; registration opened 30 days before today. */
const STARTS_IN_DAYS = 10;
const REGISTRANTS = 400;
const rupees = (amount: number) => amount * 100;

export interface DevfestSummary {
  eventId: string;
  slug: string;
  registrations: number;
  /** People with a live registration (not cancelled). */
  registered: number;
  fullSessions: string[];
  /** Photos uploaded and queued for the worker; 0 when storage was skipped. */
  photos: number;
  sampleInvitationToken: string;
}

const TRACKS = [
  { key: 'web', label: 'Web', venue: 'Hall A', capacity: 150 },
  { key: 'ai', label: 'AI and ML', venue: 'Hall B', capacity: 120 },
  { key: 'cloud', label: 'Cloud', venue: 'Hall C', capacity: 100 },
] as const;
type TrackKey = (typeof TRACKS)[number]['key'];

const SLOTS = [
  { start: '10:00', end: '10:45' },
  { start: '11:00', end: '11:45' },
  { start: '12:00', end: '12:45' },
  { start: '14:00', end: '14:45' },
];

const SESSIONS: Record<TrackKey, string[]> = {
  web: [
    'Building fast sites with modern CSS',
    'Web performance: what users actually feel',
    'Accessible forms that people finish',
    'Offline-first apps with service workers',
  ],
  ai: [
    'Gemini in your app, start to finish',
    'Fine-tuning small models on a budget',
    'Evaluating LLM features you ship',
    'On-device ML for Android',
  ],
  cloud: [
    'Serverless without surprise bills',
    'Postgres at scale on the cloud',
    'Observability for small teams',
    'Kubernetes: when not to use it',
  ],
};

/**
 * "DevFest Bhopal 2026" (DatabaseDesign "Seed data"): the open-event path. One day, 12 sessions
 * in 3 tracks with capacity, a public page with open registration and 400 registrations over
 * the last weeks (the AI track's first two sessions full), and a few gallery photos.
 */
export async function seedDevfest(
  ctx: SeedContext,
  users: SeededUsers,
  today: string,
  storage: SeedStorage | null,
): Promise<DevfestSummary> {
  const { tx, now, namespace } = ctx;
  const ids = idsFor('devfest', namespace);
  const clock = createSeedClock(today, TIME_ZONE);
  const random = createRandom(20261210);
  const eventId = ids('event');
  const slug = demoSlug('devfest-bhopal-2026', namespace);
  const { ananya, kabir } = users;
  const rohit = await upsertUser(tx, {
    key: 'rohit',
    name: 'Rohit Nair',
    email: namespace ? `rohit.${namespace}@${DEMO_DOMAIN}` : `rohit@${DEMO_DOMAIN}`,
    namespace,
  });
  const people = { ananya, kabir, rohit };
  const names = { ananya: 'Ananya Verma', kabir: 'Kabir Khan', rohit: 'Rohit Nair' };
  type Person = keyof typeof people;

  await insertEvent(ctx, {
    id: eventId,
    type: 'conference',
    name: 'DevFest Bhopal 2026',
    slug,
    description:
      'A day of talks on web, AI and cloud by the Bhopal developer community. Free to attend; pick your sessions when you register.',
    owner: ananya,
    startsOn: clock.date(STARTS_IN_DAYS),
    endsOn: clock.date(STARTS_IN_DAYS),
    timeZone: TIME_ZONE,
    status: 'planning',
    guestScope: 'per_sub_event',
    responseMode: 'open_registration',
    budgetPaise: rupees(6_00_000),
    createdAt: daysAgo(now, 90),
  });

  await tx.insert(venues).values(
    TRACKS.map((track) => ({
      id: ids(`venue:${track.key}`),
      eventId,
      name: `${track.venue}, Lake City Convention Centre`,
      address: 'Bhadbhada Road, Bhopal',
      mapUrl: 'https://maps.google.com/?q=Bhadbhada%20Road%2C%20Bhopal',
    })),
  );
  const sessionId = (track: TrackKey, slot: number) => ids(`session:${track}:${slot}`);
  await tx.insert(subEvents).values(
    SLOTS.flatMap((slot, slotIndex) =>
      TRACKS.map((track, trackIndex) => ({
        id: sessionId(track.key, slotIndex),
        eventId,
        name: SESSIONS[track.key][slotIndex]!,
        startsAt: clock.at(STARTS_IN_DAYS, slot.start),
        endsAt: clock.at(STARTS_IN_DAYS, slot.end),
        venueId: ids(`venue:${track.key}`),
        capacity: track.capacity,
        // Public with the event's open registration: listed on /e/{slug}.
        visibility: 'public',
        groupLabel: track.label,
        position: slotIndex * TRACKS.length + trackIndex,
        createdAt: daysAgo(now, 60),
      })),
    ),
  );

  const roleIds = await insertRoles(ctx, eventId, ids);
  const memberIds = await insertMembers(ctx, eventId, ids, roleIds, [
    {
      key: 'ananya',
      user: ananya,
      roles: [{ role: 'Owner' }],
      invitedBy: null,
      joinedAt: daysAgo(now, 90),
    },
    {
      key: 'rohit',
      user: rohit,
      roles: [{ role: 'Editor' }],
      invitedBy: ananya,
      joinedAt: daysAgo(now, 85),
    },
    {
      key: 'kabir',
      user: kabir,
      roles: [{ role: 'Helper' }],
      invitedBy: ananya,
      joinedAt: daysAgo(now, 21),
    },
  ]);
  const member = (key: Person) => memberIds.get(key)!;

  // Registrations: 400 people, each picks up to one session per slot. Most sign up in the last
  // fortnight; the AI track fills its first two sessions, and a few people cancel.
  const taken = new Map<string, number>();
  const contactRows: (typeof contacts.$inferInsert & { id: string; name: string })[] = [];
  const invitationRows = [];
  const coverRows = [];
  const attendanceRows = [];
  let registered = 0;
  for (let index = 0; index < REGISTRANTS; index++) {
    const first = random.pick(FIRST_NAMES);
    const last = random.pick(SURNAMES);
    const contactId = ids(`contact:${index}`);
    const invitationId = ids(`invitation:${index}`);
    const partySize = random.chance(0.06) ? 2 : 1;
    // Earlier registrants are fewer; the last week is the rush.
    const age = Math.floor(Math.pow(random.next(), 1.8) * 30);
    const at = daysAgo(now, age, random.int(0, 14));
    // Decided first: a cancelled registration doesn't hold a place.
    const cancelled = index % 37 === 5;
    const picked: string[] = [];
    for (let slot = 0; slot < SLOTS.length; slot++) {
      if (!random.chance(0.7)) continue;
      const preference = weightedTrack(random.next(), slot);
      const options = [
        preference,
        ...TRACKS.map((track) => track.key).filter((key) => key !== preference),
      ];
      for (const track of options) {
        const id = sessionId(track, slot);
        const capacity = TRACKS.find((item) => item.key === track)!.capacity;
        if (cancelled || (taken.get(id) ?? 0) + partySize <= capacity) {
          if (!cancelled) taken.set(id, (taken.get(id) ?? 0) + partySize);
          picked.push(id);
          break;
        }
      }
    }
    if (!picked.length) {
      // Everyone registers for something; the last web session always has room.
      picked.push(sessionId('web', 3));
      if (!cancelled)
        taken.set(sessionId('web', 3), (taken.get(sessionId('web', 3)) ?? 0) + partySize);
    }
    if (!cancelled) registered += partySize;

    contactRows.push({
      id: contactId,
      eventId,
      name: `${first} ${last}`,
      email: `${first}.${last}.${index}@${DEMO_DOMAIN}`.toLowerCase(),
      phone: random.chance(0.5) ? `+9199998${String(index).padStart(5, '0')}` : null,
      tags: ['registered'],
      createdAt: at,
    });
    invitationRows.push({
      id: invitationId,
      eventId,
      contactId,
      tokenHash: hashLinkToken(invitationToken(ctx.linkKey, invitationId, 1)),
      deliveryStatus: 'sent_digitally',
      sentAt: at,
      lastOpenedAt: random.chance(0.4) ? at : null,
      createdAt: at,
    });
    for (const id of picked) {
      coverRows.push({ invitationId, eventId, subEventId: id });
      attendanceRows.push({
        id: ids(`attendance:${index}:${id}`),
        eventId,
        subEventId: id,
        contactId,
        invitationId,
        source: 'registered',
        status: cancelled ? 'cancelled' : 'registered',
        partySize,
        respondedAt: cancelled ? daysAgo(now, Math.max(0, age - 2)) : at,
        createdAt: at,
      });
    }
  }
  await insertInChunks(contactRows, (rows) => tx.insert(contacts).values(rows));
  await insertInChunks(invitationRows, (rows) => tx.insert(invitations).values(rows));
  await insertInChunks(coverRows, (rows) => tx.insert(invitationSubEvents).values(rows));
  await insertInChunks(attendanceRows, (rows) => tx.insert(attendance).values(rows));

  // Tasks: the conference template's, ten days out, plus the week-of jobs.
  const template = EVENT_TEMPLATES.conference;
  const taskSpecs: TaskSpec[] = [
    ...template.tasks.map((item) => ({
      key: item.key,
      title: item.title,
      category: item.category,
      templateKey: item.key,
      subEvent: undefined,
      due: STARTS_IN_DAYS - (item.daysBefore ?? 0),
      ...STARTER_TASK_STATE[item.key]!,
    })),
    ...DEVFEST_TASKS,
  ];
  const positions = new Map<string, string | null>();
  const taskRows = taskSpecs.map((spec) => {
    const position = positionBetween(positions.get(spec.status) ?? null, null);
    positions.set(spec.status, position);
    const done = spec.status === 'done';
    return {
      id: ids(`task:${spec.key}`),
      eventId,
      subEventId: spec.session ? sessionId(spec.session[0], spec.session[1]) : null,
      title: spec.title,
      description: spec.description ?? null,
      status: spec.status,
      priority: spec.priority ?? 'medium',
      category: spec.category,
      dueOn: clock.date(spec.due),
      position,
      completedAt: done ? clock.at(Math.max(Math.min(spec.due, 0) - 1, -85), '17:00') : null,
      completedByUserId: done ? people[spec.assignees[0] ?? 'ananya'].userId : null,
      templateKey: spec.templateKey ?? null,
      createdAt: daysAgo(now, spec.templateKey ? 90 : 45),
    };
  });
  await tx.insert(tasks).values(taskRows);
  await tx.insert(taskAssignees).values(
    taskSpecs.flatMap((spec) =>
      spec.assignees.map((key) => ({
        taskId: ids(`task:${spec.key}`),
        eventId,
        memberId: member(key),
      })),
    ),
  );

  // Budget: the template's categories; sponsors pay for most of it.
  await tx.insert(budgetCategories).values(
    template.budgetCategories.map((name, position) => ({
      id: ids(`category:${name}`),
      eventId,
      name,
      plannedPaise: rupees(PLANNED[name] ?? 20_000),
      position,
      createdAt: daysAgo(now, 90),
    })),
  );
  await tx.insert(expenses).values(
    DEVFEST_EXPENSES.map((item, index) => {
      const paid =
        item.status === 'paid' ? item.amount : item.status === 'planned' ? 0 : item.paid!;
      return {
        id: ids(`expense:${index}`),
        eventId,
        categoryId: ids(`category:${item.category}`),
        title: item.title,
        vendorName: item.vendor,
        amountPaise: rupees(item.amount),
        paidPaise: rupees(paid),
        paymentStatus: item.status,
        dueOn: item.due === undefined ? null : clock.date(item.due),
        paidOn: paid > 0 ? clock.date(item.paidOn ?? -15) : null,
        paidByMemberId: paid > 0 ? member(index % 2 ? 'rohit' : 'ananya') : null,
        transactionRef: paid > 0 ? `UPI-SEED-DF-${String(index).padStart(4, '0')}` : null,
        createdAt: daysAgo(now, 70 - index * 4),
      };
    }),
  );

  // Gallery: photos from the venue visit and last year's DevFest, processed by the real worker.
  const photos = storage ? await seedPhotos() : 0;

  async function seedPhotos(): Promise<number> {
    const rows = [];
    for (const [index, photo] of PHOTOS.entries()) {
      const id = ids(`media:${index}`);
      const body = renderStagePhoto(index);
      const storageKey = mediaKey(eventId, 'gallery', id, '.png');
      try {
        await storage!.put('public', storageKey, body, 'image/png');
      } catch (error) {
        console.warn(`Gallery skipped, storage not reachable: ${(error as Error).message}`);
        return 0;
      }
      const uploader = people[photo.by];
      rows.push({
        id,
        eventId,
        kind: 'gallery',
        status: 'pending',
        bucket: 'public',
        storageKey,
        mime: 'image/png',
        bytes: body.length,
        subEventId: photo.session ? sessionId(photo.session[0], photo.session[1]) : null,
        caption: photo.caption,
        uploadedByUserId: uploader.userId,
        uploadedAt: daysAgo(now, photo.daysAgo),
        createdAt: daysAgo(now, photo.daysAgo),
      });
    }
    await tx.insert(media).values(rows);
    // The worker makes the WebP versions, exactly as for an upload. The job id carries the run,
    // so a re-seed processes the photos again instead of being taken for a duplicate.
    await tx.insert(outbox).values(
      rows.map((row) => ({
        eventId,
        topic: 'media.process',
        dedupeKey: jobId('media', row.id, 'seed', now.getTime()),
        payload: { mediaId: row.id, eventId },
      })),
    );
    return rows.length;
  }

  // History and the bell.
  const by = (key: Person) => ({ user: people[key], name: names[key] });
  const activity: ActivitySpec[] = [
    {
      at: daysAgo(now, 90),
      actor: by('ananya'),
      action: 'create',
      entityType: 'event',
      entityId: eventId,
      after: { id: eventId, name: 'DevFest Bhopal 2026', version: 1 },
    },
    ...(['rohit', 'kabir'] as const).map((key) => ({
      at: daysAgo(now, key === 'kabir' ? 21 : 85),
      actor: by(key),
      action: 'join',
      entityType: 'member',
      entityId: member(key),
      after: { id: member(key), version: 1 },
    })),
    {
      at: daysAgo(now, 30),
      actor: by('ananya'),
      action: 'update',
      entityType: 'event',
      entityId: eventId,
      before: { responseMode: 'invite_only' },
      after: { responseMode: 'open_registration', version: 1 },
    },
    ...invitationRows
      .filter((row) => row.createdAt.getTime() > daysAgo(now, 2).getTime())
      .slice(0, 15)
      .map((row) => ({
        at: row.createdAt,
        actor: { label: contactRows.find((item) => item.id === row.contactId)!.name },
        action: 'register',
        entityType: 'invitation',
        entityId: row.id,
        after: { id: row.id, version: 1 },
      })),
  ];
  activity.sort((a, b) => a.at.getTime() - b.at.getTime());
  await insertActivity(ctx, eventId, ids, activity);

  const taskTitle = (key: string) => taskSpecs.find((spec) => spec.key === key)!.title;
  await insertNotifications(ctx, eventId, ids, [
    {
      key: 'assigned:badges',
      user: kabir,
      type: 'task_assigned',
      data: {
        taskId: ids('task:badges'),
        taskTitle: taskTitle('badges'),
        actorUserId: ananya.userId,
      },
      at: daysAgo(now, 2, 5),
      read: false,
    },
    {
      key: 'assigned:help-desk',
      user: kabir,
      type: 'task_assigned',
      data: {
        taskId: ids('task:help-desk'),
        taskTitle: taskTitle('help-desk'),
        actorUserId: rohit.userId,
      },
      at: daysAgo(now, 1, 2),
      read: false,
    },
    {
      key: 'role:kabir',
      user: kabir,
      type: 'role_changed',
      data: { memberId: member('kabir'), roleNames: ['Helper'], actorUserId: ananya.userId },
      at: daysAgo(now, 21),
      read: true,
    },
    {
      key: 'assigned:livestream',
      user: ananya,
      type: 'task_assigned',
      data: {
        taskId: ids('task:livestream'),
        taskTitle: taskTitle('livestream'),
        actorUserId: rohit.userId,
      },
      at: daysAgo(now, 3),
      read: false,
    },
  ]);

  return {
    eventId,
    slug,
    registrations: REGISTRANTS,
    registered,
    fullSessions: TRACKS.flatMap((track) =>
      SLOTS.flatMap((_, slot) =>
        (taken.get(sessionId(track.key, slot)) ?? 0) >= track.capacity
          ? [SESSIONS[track.key][slot]!]
          : [],
      ),
    ),
    photos,
    sampleInvitationToken: invitationToken(ctx.linkKey, ids('invitation:0'), 1),
  };
}

/** Postgres takes at most 65,535 parameters per statement; 500 rows stays well under. */
async function insertInChunks<T>(rows: T[], insert: (rows: T[]) => Promise<unknown>) {
  for (let start = 0; start < rows.length; start += 500) {
    await insert(rows.slice(start, start + 500));
  }
}

/** The morning AI talks are the draw (they fill up); the rest split between web and cloud. */
function weightedTrack(roll: number, slot: number): TrackKey {
  const ai = slot < 2 ? 0.5 : 0.35;
  if (roll < ai) return 'ai';
  return roll < ai + (1 - ai) * 0.55 ? 'web' : 'cloud';
}

// --- Data -------------------------------------------------------------------------------

interface TaskSpec {
  key: string;
  title: string;
  category: string;
  due: number;
  status: 'todo' | 'in_progress' | 'blocked' | 'done';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  assignees: ('ananya' | 'kabir' | 'rohit')[];
  session?: [TrackKey, number];
  description?: string;
  templateKey?: string;
  subEvent?: undefined;
}

const STARTER_TASK_STATE: Record<string, Pick<TaskSpec, 'status' | 'assignees' | 'priority'>> = {
  'book-venue': { status: 'done', assignees: ['ananya'], priority: 'high' },
  sponsors: { status: 'done', assignees: ['ananya', 'rohit'] },
  'open-registration': { status: 'done', assignees: ['ananya'] },
  speakers: { status: 'done', assignees: ['rohit'], priority: 'high' },
  agenda: { status: 'done', assignees: ['rohit'] },
  av: { status: 'done', assignees: ['rohit'] },
  // Overdue.
  catering: { status: 'in_progress', assignees: ['ananya'], priority: 'high' },
  volunteers: { status: 'todo', assignees: ['ananya', 'kabir'] },
  badges: { status: 'todo', assignees: ['kabir'], priority: 'high' },
  feedback: { status: 'todo', assignees: ['rohit'], priority: 'low' },
};

const DEVFEST_TASKS: TaskSpec[] = [
  {
    key: 'photographer',
    title: 'Book a photographer',
    category: 'Marketing',
    due: -12,
    status: 'done',
    assignees: ['rohit'],
  },
  {
    key: 'swag',
    title: 'Order t-shirts and stickers',
    category: 'Swag',
    due: 2,
    status: 'in_progress',
    assignees: ['ananya'],
  },
  {
    key: 'countdown',
    title: 'Post the speaker countdown on social media',
    category: 'Marketing',
    due: 1,
    status: 'in_progress',
    assignees: ['kabir'],
  },
  {
    key: 'speaker-travel',
    title: 'Book speakers’ train tickets',
    category: 'Program',
    due: 4,
    status: 'todo',
    assignees: ['rohit'],
  },
  {
    key: 'wifi',
    title: 'Get Wi-Fi for 400 people confirmed',
    category: 'AV',
    due: 6,
    status: 'todo',
    priority: 'high',
    assignees: ['rohit'],
  },
  {
    key: 'standees',
    title: 'Print standees and signage',
    category: 'Marketing',
    due: 5,
    status: 'todo',
    assignees: ['kabir'],
  },
  {
    key: 'livestream',
    title: 'Test the livestream from Hall B',
    category: 'AV',
    due: 8,
    status: 'blocked',
    session: ['ai', 0],
    description: 'Waiting for the venue to share the network details.',
    assignees: ['ananya'],
  },
  {
    key: 'help-desk',
    title: 'Run the help desk rota',
    category: 'Team',
    due: 9,
    status: 'todo',
    assignees: ['kabir'],
  },
  {
    key: 'certificates',
    title: 'Make the certificate template',
    category: 'Program',
    due: 9,
    status: 'todo',
    priority: 'low',
    assignees: ['rohit'],
  },
  {
    key: 'hall-c-chairs',
    title: 'Add 20 chairs to Hall C',
    category: 'Venue',
    due: 7,
    status: 'todo',
    session: ['cloud', 0],
    assignees: ['kabir'],
  },
];

const PLANNED: Record<string, number> = {
  Venue: 1_50_000,
  Catering: 2_00_000,
  'AV and streaming': 80_000,
  Speakers: 60_000,
  Marketing: 30_000,
  Swag: 60_000,
  Travel: 40_000,
  Other: 20_000,
};

interface ExpenseSpec {
  category: string;
  title: string;
  vendor: string;
  amount: number;
  status: 'planned' | 'advance_paid' | 'partially_paid' | 'paid';
  paid?: number;
  due?: number;
  paidOn?: number;
}

const DEVFEST_EXPENSES: ExpenseSpec[] = [
  {
    category: 'Venue',
    title: 'Convention centre, three halls',
    vendor: 'Lake City Convention Centre',
    amount: 1_40_000,
    status: 'advance_paid',
    paid: 50_000,
    due: 3,
    paidOn: -60,
  },
  {
    category: 'Catering',
    title: 'Lunch and two tea breaks for 420',
    vendor: 'Sagar Gaire Caterers',
    amount: 1_68_000,
    status: 'planned',
    due: 8,
  },
  {
    category: 'AV and streaming',
    title: 'Projectors, mics and streaming kit',
    vendor: 'SoundWave AV',
    amount: 72_000,
    status: 'partially_paid',
    paid: 30_000,
    due: 5,
    paidOn: -20,
  },
  {
    category: 'Speakers',
    title: 'Speaker travel and stay',
    vendor: 'Hotel Palash Residency',
    amount: 38_000,
    status: 'planned',
    due: 9,
  },
  {
    category: 'Marketing',
    title: 'Standees and banners',
    vendor: 'PrintHub Bhopal',
    amount: 14_500,
    status: 'paid',
    paidOn: -6,
  },
  {
    category: 'Marketing',
    title: 'Photographer for the day',
    vendor: 'Frames by Faizan',
    amount: 15_000,
    status: 'advance_paid',
    paid: 5_000,
    due: 10,
    paidOn: -12,
  },
  {
    category: 'Swag',
    title: 'T-shirts (450)',
    vendor: 'TeeStory',
    amount: 49_500,
    status: 'advance_paid',
    paid: 20_000,
    due: 2,
    paidOn: -18,
  },
  {
    category: 'Swag',
    title: 'Stickers and lanyards',
    vendor: 'StickerMule India',
    amount: 9_800,
    status: 'paid',
    paidOn: -25,
  },
  {
    category: 'Other',
    title: 'Volunteer snacks, setup day',
    vendor: 'Manohar Dairy',
    amount: 4_200,
    status: 'planned',
    due: 9,
  },
];

const PHOTOS: {
  caption: string;
  by: 'ananya' | 'kabir' | 'rohit';
  daysAgo: number;
  session?: [TrackKey, number];
}[] = [
  { caption: 'Last year’s opening keynote', by: 'ananya', daysAgo: 40 },
  { caption: 'Venue visit: Hall A from the stage', by: 'rohit', daysAgo: 25, session: ['web', 0] },
  { caption: 'Hall B lighting test', by: 'rohit', daysAgo: 12, session: ['ai', 0] },
  { caption: 'Volunteers’ first meet-up', by: 'kabir', daysAgo: 8 },
  { caption: 'Speaker dinner, 2025', by: 'ananya', daysAgo: 40 },
  { caption: 'Hall C, set up for workshops', by: 'kabir', daysAgo: 5, session: ['cloud', 0] },
];

const FIRST_NAMES = [
  'Aarav',
  'Aditi',
  'Akash',
  'Ananya',
  'Arjun',
  'Bhavna',
  'Chetan',
  'Devansh',
  'Divya',
  'Farhan',
  'Gauri',
  'Harsh',
  'Ishaan',
  'Isha',
  'Jaya',
  'Karan',
  'Kritika',
  'Lakshya',
  'Mansi',
  'Mohit',
  'Nikita',
  'Om',
  'Prachi',
  'Pranav',
  'Rhea',
  'Rohan',
  'Sakshi',
  'Shreya',
  'Tanmay',
  'Utkarsh',
  'Vaibhav',
  'Yash',
  'Zoya',
  'Ayesha',
  'Imran',
  'Simran',
  'Tushar',
  'Ritika',
  'Aman',
  'Neha',
];
const SURNAMES = [
  'Agrawal',
  'Bhargava',
  'Chouhan',
  'Dubey',
  'Gupta',
  'Jain',
  'Khan',
  'Malviya',
  'Mishra',
  'Namdev',
  'Patel',
  'Qureshi',
  'Rajput',
  'Saxena',
  'Shrivastava',
  'Singh',
  'Soni',
  'Thakur',
  'Tiwari',
  'Verma',
  'Yadav',
  'Ahirwar',
  'Kushwaha',
  'Pandey',
];
