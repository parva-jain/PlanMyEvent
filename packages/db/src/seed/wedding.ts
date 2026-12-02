import { positionBetween } from '@pme/contracts';
import { eq } from 'drizzle-orm';
import { EVENT_TEMPLATES } from '@pme/core';

import { hashLinkToken, invitationToken } from '../invitation-links.js';
import { budgetCategories, expenses } from '../schema/budget.js';
import { subEvents, venues } from '../schema/events.js';
import { contacts, households } from '../schema/guests.js';
import { attendance, invitations, invitationSubEvents } from '../schema/invitations.js';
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
import { createRandom } from './random.js';
import { upsertUser, type SeededUsers } from './users.js';

const TIME_ZONE = 'Asia/Kolkata';
/** The wedding starts this many days after the seed runs. */
const STARTS_IN_DAYS = 18;
const rupees = (amount: number) => amount * 100;

export interface WeddingSummary {
  eventId: string;
  slug: string;
  households: number;
  guests: number;
  tasks: number;
  expenses: number;
  /** A close-family household's link token (invited to all five functions), for trying the guest view. */
  sampleInvitationToken: string;
}

/**
 * "Sharma Wedding" (DatabaseDesign "Seed data"): the closed-event path. Five sub-events,
 * invite-only except the reception (RSVP), 120 households, three card distributors, 40 tasks,
 * 12 budget categories and 25 expenses, with a history in the activity log.
 */
export async function seedWedding(
  ctx: SeedContext,
  users: SeededUsers,
  today: string,
): Promise<WeddingSummary> {
  const { tx, now, namespace } = ctx;
  const ids = idsFor('wedding', namespace);
  const clock = createSeedClock(today, TIME_ZONE);
  const random = createRandom(20261202);
  const eventId = ids('event');
  const slug = demoSlug('sharma-wedding', namespace);
  const day = (offset: number) => clock.date(STARTS_IN_DAYS + offset);

  // People without demo logins (they never sign in): always @demo.test.
  const extra = async (key: string, name: string) =>
    upsertUser(tx, {
      key,
      name,
      email: namespace ? `${key}.${namespace}@${DEMO_DOMAIN}` : `${key}@${DEMO_DOMAIN}`,
      namespace,
    });
  const sunita = await extra('sunita', 'Sunita Sharma');
  const vikram = await extra('vikram', 'Vikram Rao');
  const kavya = await extra('kavya', 'Kavya Joshi');
  const { priya, rahul, meena, arjun } = users;

  await insertEvent(ctx, {
    id: eventId,
    type: 'wedding',
    name: 'Sharma Wedding',
    slug,
    description: 'Neha and Rohan get married in Bhopal. Four days, five functions, one big family.',
    owner: priya,
    startsOn: day(0),
    endsOn: day(3),
    timeZone: TIME_ZONE,
    status: 'planning',
    guestScope: 'per_sub_event',
    responseMode: 'invite_only',
    budgetPaise: rupees(40_00_000),
    createdAt: daysAgo(now, 75),
  });

  // Venues and sub-events.
  const venueRows = [
    { key: 'home', name: 'Sharma Niwas', address: 'E-4/112, Arera Colony, Bhopal' },
    { key: 'palace', name: 'Jehan Numa Palace', address: '157 Shamla Hill, Bhopal' },
    { key: 'lawn', name: 'Lake View Lawns', address: 'VIP Road, Bhopal' },
  ];
  await tx.insert(venues).values(
    venueRows.map((venue) => ({
      id: ids(`venue:${venue.key}`),
      eventId,
      name: venue.name,
      address: venue.address,
      mapUrl: `https://maps.google.com/?q=${encodeURIComponent(`${venue.name}, Bhopal`)}`,
    })),
  );
  const subEventSpecs = [
    {
      key: 'haldi',
      name: 'Haldi',
      day: 0,
      start: '10:00',
      end: '13:00',
      venue: 'home',
      capacity: 100,
    },
    {
      key: 'mehendi',
      name: 'Mehendi',
      day: 0,
      start: '16:00',
      end: '21:00',
      venue: 'home',
      capacity: 0,
    },
    {
      key: 'sangeet',
      name: 'Sangeet',
      day: 1,
      start: '19:00',
      end: '23:00',
      venue: 'palace',
      capacity: 300,
    },
    {
      key: 'wedding',
      name: 'Wedding',
      day: 2,
      start: '17:00',
      end: '23:30',
      venue: 'palace',
      capacity: 500,
    },
    {
      key: 'reception',
      name: 'Reception dinner',
      day: 3,
      start: '19:00',
      end: '23:00',
      venue: 'lawn',
      capacity: 450,
    },
  ] as const;
  const subEventId = (key: (typeof subEventSpecs)[number]['key']) => ids(`sub_event:${key}`);

  // Members: Priya owns it, Rahul runs it with her, Kavya is the planner, three people hand out
  // cards, and Arjun helps with the sangeet only.
  const roleIds = await insertRoles(ctx, eventId, ids, [
    {
      name: 'Card distributor',
      description: 'Hands out invitation cards and marks them delivered',
      permissions: [
        'event.view',
        'subevents.view',
        'guests.view',
        'tasks.view',
        'tasks.update_own',
      ],
    },
  ]);

  // Sub-events need to exist before scoped role assignments; capacity of the mehendi is set
  // once its confirmations are known (below), so it reads as nearly full.
  await tx.insert(subEvents).values(
    subEventSpecs.map((item, position) => ({
      id: subEventId(item.key),
      eventId,
      name: item.name,
      startsAt: clock.at(STARTS_IN_DAYS + item.day, item.start),
      endsAt: clock.at(STARTS_IN_DAYS + item.day, item.end),
      venueId: ids(`venue:${item.venue}`),
      capacity: item.capacity || null,
      visibility: 'invite_only',
      responseMode: item.key === 'reception' ? 'invite_rsvp' : null,
      position,
      createdAt: daysAgo(now, 75),
    })),
  );

  const memberIds = await insertMembers(ctx, eventId, ids, roleIds, [
    {
      key: 'priya',
      user: priya,
      roles: [{ role: 'Owner' }],
      invitedBy: null,
      joinedAt: daysAgo(now, 75),
    },
    {
      key: 'rahul',
      user: rahul,
      roles: [{ role: 'Admin' }],
      invitedBy: priya,
      joinedAt: daysAgo(now, 74),
    },
    {
      key: 'kavya',
      user: kavya,
      roles: [{ role: 'Editor' }],
      invitedBy: priya,
      joinedAt: daysAgo(now, 60),
    },
    {
      key: 'meena',
      user: meena,
      roles: [{ role: 'Card distributor' }],
      invitedBy: rahul,
      joinedAt: daysAgo(now, 30),
    },
    {
      key: 'sunita',
      user: sunita,
      roles: [{ role: 'Card distributor' }],
      invitedBy: rahul,
      joinedAt: daysAgo(now, 30),
    },
    {
      key: 'vikram',
      user: vikram,
      roles: [{ role: 'Card distributor' }],
      invitedBy: rahul,
      joinedAt: daysAgo(now, 29),
    },
    {
      key: 'arjun',
      user: arjun,
      roles: [{ role: 'Helper', subEventIds: [subEventId('sangeet')] }],
      invitedBy: priya,
      joinedAt: daysAgo(now, 20),
    },
  ]);
  const member = (key: string) => memberIds.get(key)!;
  const people = { priya, rahul, kavya, meena, arjun, sunita, vikram };
  const names: Record<keyof typeof people, string> = {
    priya: 'Priya Sharma',
    rahul: 'Rahul Sharma',
    kavya: 'Kavya Joshi',
    meena: 'Meena Iyer',
    arjun: 'Arjun Mehta',
    sunita: 'Sunita Sharma',
    vikram: 'Vikram Rao',
  };

  // Guests: 120 households, invited per sub-event.
  const guests = buildHouseholds(random);
  await tx.insert(households).values(
    guests.map((household, index) => ({
      id: ids(`household:${index}`),
      eventId,
      name: household.name,
      expectedCount: household.expected,
      createdAt: daysAgo(now, 50 - Math.floor(index / 10)),
    })),
  );
  const contactRows = guests.flatMap((household, index) =>
    household.contacts.map((person, n) => ({
      id: ids(`contact:${index}:${n}`),
      eventId,
      householdId: ids(`household:${index}`),
      name: person.name,
      phone: person.phone,
      email: person.email,
      tags: household.tags,
      createdAt: daysAgo(now, 50 - Math.floor(index / 10)),
    })),
  );
  await tx.insert(contacts).values(contactRows);
  for (const [index] of guests.entries()) {
    await tx
      .update(households)
      .set({ primaryContactId: ids(`contact:${index}:0`) })
      .where(eq(households.id, ids(`household:${index}`)));
  }

  // Invitations: close family to everything, relatives from the mehendi on, everyone else to the
  // wedding and the reception. Cards go out in person (by the three distributors) or digitally.
  const distributors = ['meena', 'sunita', 'vikram'];
  const invitationRows = [];
  const coverRows = [];
  const attendanceRows = [];
  let mehendiConfirmed = 0;
  for (const [index, household] of guests.entries()) {
    const invitationId = ids(`invitation:${index}`);
    const covers: (typeof subEventSpecs)[number]['key'][] =
      index < 25
        ? ['haldi', 'mehendi', 'sangeet', 'wedding', 'reception']
        : index < 50
          ? ['mehendi', 'sangeet', 'wedding', 'reception']
          : ['wedding', 'reception'];
    const delivery =
      index % 4 === 3 && index >= 60
        ? 'not_sent'
        : index % 3 === 0
          ? 'sent_digitally'
          : 'delivered_in_person';
    const sentAt =
      delivery === 'not_sent' ? null : daysAgo(now, random.int(4, 16), random.int(0, 10));
    invitationRows.push({
      id: invitationId,
      eventId,
      householdId: ids(`household:${index}`),
      tokenHash: hashLinkToken(invitationToken(ctx.linkKey, invitationId, 1)),
      deliveryStatus: delivery,
      distributorMemberId:
        delivery === 'sent_digitally' ? null : member(distributors[index % distributors.length]!),
      sentAt,
      deliveredAt: delivery === 'delivered_in_person' ? sentAt : null,
      lastOpenedAt:
        sentAt && random.chance(0.6) ? daysAgo(now, random.int(0, 3), random.int(0, 20)) : null,
      createdAt: daysAgo(now, 20),
    });
    for (const key of covers) {
      coverRows.push({ invitationId, eventId, subEventId: subEventId(key) });
      const status = sentAt ? responseFor(key, random) : 'invited';
      const partySize =
        status === 'confirmed' && household.expected > 2 && random.chance(0.2)
          ? household.expected - 1
          : household.expected;
      if (key === 'mehendi' && status === 'confirmed') mehendiConfirmed += partySize;
      attendanceRows.push({
        id: ids(`attendance:${index}:${key}`),
        eventId,
        subEventId: subEventId(key),
        householdId: ids(`household:${index}`),
        invitationId,
        source: 'invited',
        status,
        partySize,
        respondedAt:
          status === 'invited' ? null : daysAgo(now, random.int(0, 9), random.int(0, 20)),
        createdAt: daysAgo(now, 20),
      });
    }
  }
  await tx.insert(invitations).values(invitationRows);
  await tx.insert(invitationSubEvents).values(coverRows);
  await tx.insert(attendance).values(attendanceRows);
  // The mehendi is at 94% of its capacity, so it shows under "Needs your attention".
  await tx
    .update(subEvents)
    .set({ capacity: Math.ceil(mehendiConfirmed / 0.94) })
    .where(eq(subEvents.id, subEventId('mehendi')));

  // Tasks: the template's starter tasks (mostly done by now) and the last-weeks rush.
  const template = EVENT_TEMPLATES.wedding;
  const taskSpecs: TaskSpec[] = [
    ...template.tasks.map((item) => ({
      key: item.key,
      title: item.title,
      category: item.category,
      templateKey: item.key,
      subEvent: item.subEvent
        ? subEventSpecs.find((spec) => spec.name === item.subEvent)?.key
        : undefined,
      due: STARTS_IN_DAYS - (item.daysBefore ?? STARTS_IN_DAYS),
      ...STARTER_TASK_STATE[item.key]!,
    })),
    ...WEDDING_TASKS,
  ];
  const positions = new Map<string, string | null>();
  const taskRows = taskSpecs.map((spec) => {
    const parentId = spec.parent ? ids(`task:${spec.parent}`) : null;
    const column = `${spec.status}:${parentId ?? ''}`;
    const position = positionBetween(positions.get(column) ?? null, null);
    positions.set(column, position);
    const done = spec.status === 'done';
    const completer = people[spec.assignees?.[0] ?? 'priya'];
    return {
      id: ids(`task:${spec.key}`),
      eventId,
      subEventId: spec.subEvent ? subEventId(spec.subEvent) : null,
      parentTaskId: parentId,
      title: spec.title,
      description: spec.description ?? null,
      status: spec.status,
      priority: spec.priority ?? 'medium',
      category: spec.category,
      dueOn: clock.date(spec.due),
      position,
      completedAt: done ? clock.at(Math.max(Math.min(spec.due, 0) - 1, -70), '18:00') : null,
      completedByUserId: done ? completer.userId : null,
      templateKey: spec.templateKey ?? null,
      createdAt: daysAgo(now, spec.templateKey ? 75 : 40),
    };
  });
  // Parents before subtasks (the composite foreign key on parent_task_id).
  await tx.insert(tasks).values(taskRows.filter((row) => !row.parentTaskId));
  await tx.insert(tasks).values(taskRows.filter((row) => row.parentTaskId));
  await tx.insert(taskAssignees).values(
    taskSpecs.flatMap((spec) =>
      (spec.assignees ?? []).map((key) => ({
        taskId: ids(`task:${spec.key}`),
        eventId,
        memberId: member(key),
      })),
    ),
  );

  // Budget: the template's 12 categories and 25 expenses in every payment state.
  await tx.insert(budgetCategories).values(
    template.budgetCategories.map((name, position) => ({
      id: ids(`category:${name}`),
      eventId,
      name,
      plannedPaise: rupees(PLANNED[name] ?? 50_000),
      position,
      createdAt: daysAgo(now, 75),
    })),
  );
  await tx.insert(expenses).values(
    WEDDING_EXPENSES.map((item, index) => {
      const paid =
        item.status === 'paid' ? item.amount : item.status === 'planned' ? 0 : item.paid!;
      return {
        id: ids(`expense:${index}`),
        eventId,
        categoryId: ids(`category:${item.category}`),
        subEventId: item.subEvent ? subEventId(item.subEvent) : null,
        title: item.title,
        vendorName: item.vendor,
        amountPaise: rupees(item.amount),
        paidPaise: rupees(paid),
        paymentStatus: item.status,
        dueOn: item.due === undefined ? null : clock.date(item.due),
        paidOn: paid > 0 ? clock.date(item.paidOn ?? -20) : null,
        paidByMemberId: paid > 0 ? member(index % 3 === 0 ? 'rahul' : 'priya') : null,
        transactionRef: paid > 0 ? `UPI-SEED-${String(index).padStart(4, '0')}` : null,
        createdAt: daysAgo(now, 60 - index * 2),
      };
    }),
  );

  // History: the activity feed and the bell.
  const by = (key: keyof typeof people) => ({ user: people[key], name: names[key] });
  const taskRow = (key: string) => taskRows.find((row) => row.id === ids(`task:${key}`))!;
  const activity: ActivitySpec[] = [
    {
      at: daysAgo(now, 75),
      actor: by('priya'),
      action: 'create',
      entityType: 'event',
      entityId: eventId,
      after: { id: eventId, name: 'Sharma Wedding', version: 1 },
    },
    ...['rahul', 'kavya', 'meena', 'sunita', 'vikram', 'arjun'].map((key) => ({
      at: daysAgo(now, key === 'arjun' ? 20 : key === 'kavya' ? 60 : 30),
      actor: by(key as keyof typeof people),
      action: 'join',
      entityType: 'member',
      entityId: member(key),
      after: { id: member(key), version: 1 },
    })),
    ...taskSpecs
      .filter((spec) => spec.status === 'done' && spec.due > -12 && !spec.parent)
      .map((spec, index) => ({
        at: daysAgo(now, Math.max(1, -spec.due + 1), index),
        actor: by(spec.assignees?.[0] ?? 'priya'),
        action: 'update',
        entityType: 'task',
        entityId: ids(`task:${spec.key}`),
        before: { status: 'in_progress' },
        after: { title: spec.title, status: 'done', version: 1 },
      })),
    ...WEDDING_EXPENSES.slice(-6).map((item, n) => {
      const index = WEDDING_EXPENSES.length - 6 + n;
      return {
        at: daysAgo(now, 60 - index * 2),
        actor: by(index % 3 === 0 ? 'rahul' : 'priya'),
        action: 'create',
        entityType: 'expense',
        entityId: ids(`expense:${index}`),
        after: { title: item.title, amountPaise: rupees(item.amount), version: 1 },
      };
    }),
    ...attendanceRows
      .filter((row) => row.subEventId === subEventId('reception') && row.status !== 'invited')
      .slice(0, 12)
      .map((row) => ({
        at: row.respondedAt!,
        actor: { label: guests[indexOfHousehold(row.householdId, ids)]!.name },
        action: 'update',
        entityType: 'attendance',
        entityId: row.id,
        before: { subEventId: row.subEventId, status: 'invited', partySize: row.partySize },
        after: { subEventId: row.subEventId, status: row.status, partySize: row.partySize },
      })),
  ];
  activity.sort((a, b) => a.at.getTime() - b.at.getTime());
  await insertActivity(ctx, eventId, ids, activity);

  const assigned = (
    key: string,
    user: keyof typeof people,
    from: keyof typeof people,
    ago: number,
    read: boolean,
  ) => ({
    key: `assigned:${key}:${user}`,
    user: people[user],
    type: 'task_assigned' as const,
    data: {
      taskId: ids(`task:${key}`),
      taskTitle: taskRow(key).title,
      actorUserId: people[from].userId,
    },
    at: daysAgo(now, ago, 3),
    read,
  });
  await insertNotifications(ctx, eventId, ids, [
    assigned('sangeet-stage', 'arjun', 'priya', 3, false),
    assigned('sangeet-sound-check', 'arjun', 'priya', 1, false),
    assigned('collect-outfits', 'priya', 'rahul', 2, false),
    assigned('final-headcount', 'rahul', 'priya', 6, true),
    {
      key: 'due:guest-stay',
      user: rahul,
      type: 'task_due',
      data: {
        taskId: ids('task:guest-stay'),
        taskTitle: taskRow('guest-stay').title,
        dueOn: taskRow('guest-stay').dueOn,
      },
      at: clock.at(STARTS_IN_DAYS - 30, '08:30'),
      read: true,
      dedupeKey: `task_due-${ids('task:guest-stay')}-${taskRow('guest-stay').dueOn}`,
    },
    {
      key: 'role:meena',
      user: meena,
      type: 'role_changed',
      data: {
        memberId: member('meena'),
        roleNames: ['Card distributor'],
        actorUserId: rahul.userId,
      },
      at: daysAgo(now, 30),
      read: true,
    },
  ]);

  return {
    eventId,
    slug,
    households: guests.length,
    guests: guests.reduce((sum, household) => sum + household.expected, 0),
    tasks: taskRows.length,
    expenses: WEDDING_EXPENSES.length,
    sampleInvitationToken: invitationToken(ctx.linkKey, ids('invitation:0'), 1),
  };
}

// --- Data -------------------------------------------------------------------------------

type MemberKey = 'priya' | 'rahul' | 'kavya' | 'meena' | 'arjun' | 'sunita' | 'vikram';

interface TaskSpec {
  key: string;
  title: string;
  category: string;
  /** Days from today. */
  due: number;
  status: 'todo' | 'in_progress' | 'blocked' | 'done';
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  subEvent?: 'haldi' | 'mehendi' | 'sangeet' | 'wedding' | 'reception';
  assignees?: MemberKey[];
  parent?: string;
  description?: string;
  templateKey?: string;
}

/** Where each starter task stands 18 days before the wedding. */
const STARTER_TASK_STATE: Record<string, Pick<TaskSpec, 'status' | 'assignees' | 'priority'>> = {
  'book-venue': { status: 'done', assignees: ['priya'], priority: 'high' },
  'book-caterer': { status: 'done', assignees: ['rahul'], priority: 'high' },
  'book-photographer': { status: 'done', assignees: ['kavya'] },
  'book-decorator': { status: 'done', assignees: ['kavya'] },
  'guest-list': { status: 'done', assignees: ['priya', 'rahul'], priority: 'high' },
  'book-pandit': { status: 'done', assignees: ['rahul'] },
  outfits: { status: 'done', assignees: ['priya'] },
  'mehendi-artist': { status: 'done', assignees: ['kavya'] },
  'sangeet-dj': { status: 'done', assignees: ['kavya'] },
  // Overdue: still going, or not started.
  invitations: { status: 'in_progress', assignees: ['rahul', 'meena'], priority: 'high' },
  'guest-stay': { status: 'todo', assignees: ['rahul'], priority: 'high' },
  'return-gifts': { status: 'todo', assignees: ['priya'] },
};

const WEDDING_TASKS: TaskSpec[] = [
  // Subtasks of "Send the invitations".
  {
    key: 'print-cards',
    title: 'Print the invitation cards',
    category: 'Guests',
    due: -20,
    status: 'done',
    parent: 'invitations',
    assignees: ['rahul'],
  },
  {
    key: 'outstation-cards',
    title: 'Courier cards to outstation family',
    category: 'Guests',
    due: -14,
    status: 'done',
    parent: 'invitations',
    assignees: ['sunita'],
  },
  {
    key: 'hand-cards',
    title: 'Hand out cards in Bhopal',
    category: 'Guests',
    due: -2,
    status: 'in_progress',
    parent: 'invitations',
    assignees: ['meena', 'vikram'],
  },
  {
    key: 'digital-cards',
    title: 'Send the e-card on WhatsApp',
    category: 'Guests',
    due: -5,
    status: 'done',
    parent: 'invitations',
    assignees: ['rahul'],
  },
  // Done earlier.
  {
    key: 'hotel-block',
    title: 'Confirm the hotel room block',
    category: 'Logistics',
    due: -20,
    status: 'done',
    assignees: ['rahul'],
  },
  {
    key: 'florist',
    title: 'Book the florist',
    category: 'Decor',
    due: -30,
    status: 'done',
    assignees: ['kavya'],
  },
  {
    key: 'reception-menu',
    title: 'Finalise the reception menu',
    category: 'Catering',
    due: -8,
    status: 'done',
    subEvent: 'reception',
    assignees: ['priya', 'kavya'],
  },
  {
    key: 'makeup',
    title: 'Book the makeup artist',
    category: 'Clothing',
    due: -25,
    status: 'done',
    assignees: ['priya'],
  },
  {
    key: 'jewellery',
    title: 'Pick up jewellery from the safe locker',
    category: 'Jewellery',
    due: -6,
    status: 'done',
    assignees: ['priya'],
  },
  {
    key: 'mehendi-cones',
    title: 'Order organic mehendi cones',
    category: 'Mehendi',
    due: -4,
    status: 'done',
    subEvent: 'mehendi',
    assignees: ['kavya'],
  },
  // This week.
  {
    key: 'final-headcount',
    title: 'Confirm final headcount with the caterer',
    category: 'Catering',
    due: 2,
    status: 'todo',
    priority: 'high',
    assignees: ['rahul'],
  },
  {
    key: 'rsvp-reminder',
    title: 'Remind guests to RSVP for the reception',
    category: 'Guests',
    due: 3,
    status: 'todo',
    subEvent: 'reception',
    assignees: ['rahul'],
  },
  {
    key: 'decor-instalment',
    title: "Pay the decorator's second instalment",
    category: 'Decor',
    due: 4,
    status: 'todo',
    priority: 'high',
    assignees: ['priya'],
  },
  {
    key: 'collect-outfits',
    title: 'Collect outfits from the tailor',
    category: 'Clothing',
    due: 5,
    status: 'todo',
    assignees: ['priya'],
  },
  {
    key: 'sangeet-rehearsal',
    title: 'Rehearse the sangeet performances',
    category: 'Entertainment',
    due: 6,
    status: 'in_progress',
    subEvent: 'sangeet',
    assignees: ['arjun'],
  },
  // Later.
  {
    key: 'cake',
    title: 'Order the wedding cake',
    category: 'Catering',
    due: 8,
    status: 'todo',
    subEvent: 'reception',
    assignees: ['kavya'],
  },
  {
    key: 'ghodi',
    title: 'Book the ghodi and band for the baraat',
    category: 'Rituals',
    due: 9,
    status: 'todo',
    subEvent: 'wedding',
    priority: 'high',
    assignees: ['rahul'],
  },
  {
    key: 'baraat-transport',
    title: 'Arrange buses for the baraat',
    category: 'Logistics',
    due: 10,
    status: 'todo',
    subEvent: 'wedding',
    assignees: ['rahul'],
  },
  {
    key: 'generator',
    title: 'Arrange a backup generator',
    category: 'Venue',
    due: 10,
    status: 'blocked',
    subEvent: 'reception',
    description: 'Waiting for the lawn owner to confirm the power load.',
    assignees: ['kavya'],
  },
  {
    key: 'shot-list',
    title: 'Share the shot list with the photographer',
    category: 'Photography',
    due: 11,
    status: 'todo',
    assignees: ['priya'],
  },
  {
    key: 'valet',
    title: 'Hire valet parking for the reception',
    category: 'Logistics',
    due: 12,
    status: 'blocked',
    subEvent: 'reception',
    description: 'Two quotes in; need the final car count.',
    assignees: ['rahul'],
  },
  {
    key: 'mehendi-playlist',
    title: 'Make the mehendi playlist',
    category: 'Entertainment',
    due: 12,
    status: 'todo',
    subEvent: 'mehendi',
    priority: 'low',
    assignees: ['kavya'],
  },
  {
    key: 'sangeet-stage',
    title: 'Sort out the sangeet stage and lighting',
    category: 'Decor',
    due: 13,
    status: 'in_progress',
    subEvent: 'sangeet',
    assignees: ['arjun'],
  },
  {
    key: 'pooja-samagri',
    title: 'Buy pooja samagri',
    category: 'Rituals',
    due: 14,
    status: 'todo',
    subEvent: 'wedding',
    assignees: ['sunita'],
  },
  {
    key: 'welcome-kits',
    title: 'Pack welcome kits for outstation guests',
    category: 'Logistics',
    due: 15,
    status: 'todo',
    assignees: ['sunita', 'meena'],
  },
  {
    key: 'seating',
    title: 'Print the seating plan',
    category: 'Guests',
    due: 16,
    status: 'todo',
    subEvent: 'reception',
    priority: 'low',
    assignees: ['kavya'],
  },
  {
    key: 'haldi-stage',
    title: 'Set up the haldi corner at home',
    category: 'Decor',
    due: 17,
    status: 'todo',
    subEvent: 'haldi',
    assignees: ['sunita'],
  },
  {
    key: 'sangeet-sound-check',
    title: 'Sound check at the palace',
    category: 'Entertainment',
    due: 19,
    status: 'todo',
    subEvent: 'sangeet',
    assignees: ['arjun'],
  },
];

const PLANNED: Record<string, number> = {
  Venue: 8_00_000,
  Catering: 9_00_000,
  Decor: 3_50_000,
  Photography: 2_50_000,
  Clothing: 3_00_000,
  Jewellery: 4_00_000,
  Mehendi: 60_000,
  Entertainment: 1_50_000,
  Rituals: 75_000,
  Invitations: 80_000,
  Gifts: 1_20_000,
  'Travel and stay': 2_00_000,
};

interface ExpenseSpec {
  category: string;
  title: string;
  vendor: string;
  amount: number;
  status: 'planned' | 'advance_paid' | 'partially_paid' | 'paid';
  paid?: number;
  /** Days from today. */
  due?: number;
  paidOn?: number;
  subEvent?: 'haldi' | 'mehendi' | 'sangeet' | 'wedding' | 'reception';
}

const WEDDING_EXPENSES: ExpenseSpec[] = [
  {
    category: 'Venue',
    title: 'Jehan Numa Palace banquet hall',
    vendor: 'Jehan Numa Palace',
    amount: 4_50_000,
    status: 'advance_paid',
    paid: 1_50_000,
    due: 10,
    paidOn: -60,
    subEvent: 'wedding',
  },
  {
    category: 'Venue',
    title: 'Lake View Lawns',
    vendor: 'Lake View Lawns',
    amount: 2_20_000,
    status: 'partially_paid',
    paid: 1_20_000,
    due: 5,
    paidOn: -30,
    subEvent: 'reception',
  },
  {
    category: 'Catering',
    title: 'Wedding and reception dinner',
    vendor: 'Shree Caterers',
    amount: 6_80_000,
    status: 'advance_paid',
    paid: 2_00_000,
    due: 14,
    paidOn: -45,
  },
  {
    category: 'Catering',
    title: 'Sangeet snacks and bar',
    vendor: 'Shree Caterers',
    amount: 1_40_000,
    status: 'planned',
    due: 15,
    subEvent: 'sangeet',
  },
  {
    category: 'Catering',
    title: 'Haldi and mehendi lunch',
    vendor: 'Annapurna Rasoi',
    amount: 65_000,
    status: 'planned',
    due: 3,
  },
  {
    category: 'Decor',
    title: 'Stage and mandap decor',
    vendor: 'Phoolwala Decorators',
    amount: 2_40_000,
    status: 'partially_paid',
    paid: 1_00_000,
    due: 4,
    paidOn: -40,
  },
  {
    category: 'Decor',
    title: 'Flowers for all functions',
    vendor: 'Bhopal Flower Mart',
    amount: 85_000,
    status: 'advance_paid',
    paid: 25_000,
    due: 16,
    paidOn: -28,
  },
  {
    category: 'Photography',
    title: 'Photo and video, four days',
    vendor: 'Candid Frames Studio',
    amount: 2_10_000,
    status: 'advance_paid',
    paid: 70_000,
    due: 20,
    paidOn: -100,
  },
  {
    category: 'Clothing',
    title: "Bride's lehenga",
    vendor: 'Rangoli Couture',
    amount: 1_45_000,
    status: 'paid',
    paidOn: -35,
  },
  {
    category: 'Clothing',
    title: "Groom's sherwani",
    vendor: 'Manyavar',
    amount: 62_000,
    status: 'paid',
    paidOn: -33,
  },
  {
    category: 'Clothing',
    title: 'Makeup and hair, three functions',
    vendor: 'Glow by Nidhi',
    amount: 48_000,
    status: 'advance_paid',
    paid: 15_000,
    due: 18,
    paidOn: -25,
  },
  {
    category: 'Jewellery',
    title: 'Bridal jewellery set',
    vendor: 'Tanishq, MP Nagar',
    amount: 3_20_000,
    status: 'paid',
    paidOn: -50,
  },
  {
    category: 'Mehendi',
    title: 'Mehendi artists (4)',
    vendor: 'Henna by Rukhsar',
    amount: 32_000,
    status: 'advance_paid',
    paid: 8_000,
    due: 18,
    paidOn: -20,
    subEvent: 'mehendi',
  },
  {
    category: 'Entertainment',
    title: 'DJ and lights',
    vendor: 'DJ Sunny Events',
    amount: 75_000,
    status: 'advance_paid',
    paid: 20_000,
    due: 19,
    paidOn: -55,
    subEvent: 'sangeet',
  },
  {
    category: 'Entertainment',
    title: 'Choreographer, 6 sessions',
    vendor: 'Step Up Dance Studio',
    amount: 36_000,
    status: 'partially_paid',
    paid: 18_000,
    due: 6,
    paidOn: -15,
    subEvent: 'sangeet',
  },
  {
    category: 'Entertainment',
    title: 'Dhol for the baraat',
    vendor: 'Punjab Dhol Group',
    amount: 18_000,
    status: 'planned',
    due: 20,
    subEvent: 'wedding',
  },
  {
    category: 'Rituals',
    title: 'Pandit ji dakshina',
    vendor: 'Pt. Ramesh Shastri',
    amount: 21_000,
    status: 'planned',
    due: 20,
    subEvent: 'wedding',
  },
  {
    category: 'Rituals',
    title: 'Ghodi and band',
    vendor: 'Shahi Band',
    amount: 35_000,
    status: 'planned',
    due: 12,
    subEvent: 'wedding',
  },
  {
    category: 'Invitations',
    title: 'Invitation cards (400)',
    vendor: 'Kalpana Printers',
    amount: 48_000,
    status: 'paid',
    paidOn: -22,
  },
  {
    category: 'Invitations',
    title: 'Courier for outstation cards',
    vendor: 'Blue Dart',
    amount: 6_500,
    status: 'paid',
    paidOn: -14,
  },
  {
    category: 'Gifts',
    title: 'Return gifts (200)',
    vendor: 'Chokhi Dhani Handicrafts',
    amount: 90_000,
    status: 'planned',
    due: 9,
  },
  {
    category: 'Gifts',
    title: 'Dry fruit boxes for family',
    vendor: 'Kaju Kesar Mithai',
    amount: 28_000,
    status: 'planned',
    due: 13,
  },
  {
    category: 'Travel and stay',
    title: 'Hotel rooms, 3 nights x 18',
    vendor: 'Hotel Lake Pearl',
    amount: 1_62_000,
    status: 'advance_paid',
    paid: 50_000,
    due: 17,
    paidOn: -20,
  },
  {
    category: 'Travel and stay',
    title: 'Airport pickups',
    vendor: 'Bhopal Cabs',
    amount: 24_000,
    status: 'planned',
    due: 17,
  },
  {
    category: 'Venue',
    title: 'Tent and chairs at home',
    vendor: 'Raju Tent House',
    amount: 40_000,
    status: 'paid',
    paidOn: -4,
    subEvent: 'haldi',
  },
];

const FIRST_NAMES = [
  'Amit',
  'Anil',
  'Deepak',
  'Gaurav',
  'Harish',
  'Kiran',
  'Manoj',
  'Naveen',
  'Pankaj',
  'Rajesh',
  'Sanjay',
  'Suresh',
  'Vinod',
  'Ashok',
  'Ramesh',
  'Mahesh',
  'Nitin',
  'Rakesh',
  'Sunil',
  'Vivek',
  'Anita',
  'Geeta',
  'Kavita',
  'Neha',
  'Pooja',
  'Rekha',
  'Seema',
  'Shalini',
  'Usha',
  'Vandana',
];
const SPOUSES = [
  'Sunita',
  'Meera',
  'Asha',
  'Lata',
  'Nisha',
  'Ritu',
  'Shobha',
  'Swati',
  'Archana',
  'Jyoti',
];
const SURNAMES = [
  'Sharma',
  'Verma',
  'Gupta',
  'Agarwal',
  'Jain',
  'Mehta',
  'Iyer',
  'Nair',
  'Reddy',
  'Kapoor',
  'Malhotra',
  'Chauhan',
  'Saxena',
  'Tiwari',
  'Mishra',
  'Pandey',
  'Joshi',
  'Bansal',
  'Khanna',
  'Singh',
  'Patel',
  'Desai',
  'Rao',
  'Bhatia',
];

interface GuestHousehold {
  name: string;
  expected: number;
  tags: string[];
  contacts: { name: string; phone: string | null; email: string | null }[];
}

/** 120 households: family first (they're invited to more), then relatives, friends, office. */
function buildHouseholds(random: ReturnType<typeof createRandom>): GuestHousehold[] {
  const result: GuestHousehold[] = [];
  for (let index = 0; index < 120; index++) {
    const surname =
      index < 25 ? (index % 2 ? 'Sharma' : random.pick(SURNAMES)) : random.pick(SURNAMES);
    const first = random.pick(FIRST_NAMES);
    const tags =
      index < 25 ? ['family'] : index < 50 ? ['relatives'] : index < 90 ? ['friends'] : ['office'];
    tags.push(index % 2 ? "bride's side" : "groom's side");
    const expected = index < 50 ? random.int(2, 6) : random.int(1, 4);
    const handle = `${first}.${surname}.${index}`.toLowerCase();
    const contactsOf: GuestHousehold['contacts'] = [
      {
        name: `${first} ${surname}`,
        // 99999 0xxxx: an obviously made-up block; seeded guests must never be messaged.
        phone: `+9199999${String(index).padStart(5, '0')}`,
        email: random.chance(0.7) ? `${handle}@${DEMO_DOMAIN}` : null,
      },
    ];
    if (expected >= 2 && random.chance(0.5)) {
      contactsOf.push({ name: `${random.pick(SPOUSES)} ${surname}`, phone: null, email: null });
    }
    result.push({
      name: `${first} ${surname} family`,
      expected,
      tags,
      contacts: contactsOf,
    });
  }
  return result;
}

/** How a household answered for one sub-event, once their card reached them. */
function responseFor(
  key: 'haldi' | 'mehendi' | 'sangeet' | 'wedding' | 'reception',
  random: ReturnType<typeof createRandom>,
): 'invited' | 'confirmed' | 'declined' {
  const rates: Record<typeof key, [number, number]> = {
    haldi: [0.7, 0.05],
    mehendi: [0.9, 0.04],
    sangeet: [0.55, 0.1],
    wedding: [0.6, 0.05],
    reception: [0.45, 0.12],
  };
  const [confirm, decline] = rates[key];
  const roll = random.next();
  return roll < confirm ? 'confirmed' : roll < confirm + decline ? 'declined' : 'invited';
}

function indexOfHousehold(householdId: string, ids: (key: string) => string): number {
  for (let index = 0; index < 120; index++) {
    if (ids(`household:${index}`) === householdId) return index;
  }
  return 0;
}
