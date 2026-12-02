import { STANDARD_ROLES, type Permission } from '@pme/contracts';
import { EVENT_TEMPLATES } from '@pme/core';

import type { DrizzleTx } from '../runtime.js';
import { activityLog } from '../schema/activity.js';
import { events, eventModules } from '../schema/events.js';
import { notifications } from '../schema/notifications.js';
import { members, roleAssignments, roleAssignmentScopes, roles } from '../schema/team.js';
import { seedId } from './ids.js';
import type { SeededUser } from './users.js';

/** What every event seed gets from runSeed. */
export interface SeedContext {
  tx: DrizzleTx;
  namespace: string;
  /** The real "today" (UTC instant) the relative dates hang off; rows can't be in the future. */
  now: Date;
  /** INVITATION_LINK_KEY, so seeded invitation links open like real ones. */
  linkKey: string;
}

/** Fixed ids scoped to one demo event: `ids('task:3')`. */
export function idsFor(eventKey: string, namespace: string) {
  return (key: string) => seedId(`${eventKey}:${key}`, namespace);
}

/**
 * The public slug. The real demo gets a bare one (`sharma-wedding`), which app-made slugs never
 * are (they always end in a 4-character suffix); test runs get a namespaced one.
 */
export function demoSlug(base: string, namespace: string): string {
  return namespace ? `${base}-t${seedId('slug', namespace).slice(-6)}` : base;
}

export interface EventSpec {
  id: string;
  type: keyof typeof EVENT_TEMPLATES;
  name: string;
  slug: string;
  description: string;
  owner: SeededUser;
  startsOn: string;
  endsOn: string;
  timeZone: string;
  status: 'planning' | 'live';
  guestScope: 'whole_event' | 'per_sub_event';
  responseMode: 'invite_only' | 'invite_rsvp' | 'open_registration';
  budgetPaise: number | null;
  createdAt: Date;
  /** Modules switched on, beyond the template's. */
  modules?: Partial<Record<'guests' | 'registration' | 'gallery', boolean>>;
}

/** The event row and its modules, as events.create would make them. */
export async function insertEvent(ctx: SeedContext, spec: EventSpec): Promise<void> {
  const { tx } = ctx;
  await tx.insert(events).values({
    id: spec.id,
    workspaceId: spec.owner.workspaceId,
    ownerUserId: spec.owner.userId,
    type: spec.type,
    name: spec.name,
    slug: spec.slug,
    description: spec.description,
    startsOn: spec.startsOn,
    endsOn: spec.endsOn,
    timeZone: spec.timeZone,
    status: spec.status,
    guestScope: spec.guestScope,
    responseMode: spec.responseMode,
    budgetPaise: spec.budgetPaise,
    createdAt: spec.createdAt,
    updatedAt: spec.createdAt,
  });
  await tx.insert(eventModules).values(
    EVENT_TEMPLATES[spec.type].modules.map(({ module, enabled }) => ({
      eventId: spec.id,
      module,
      enabled: spec.modules?.[module] ?? enabled,
      config: {},
    })),
  );
}

/** The standard roles plus any custom ones; returns role ids by name. */
export async function insertRoles(
  ctx: SeedContext,
  eventId: string,
  ids: (key: string) => string,
  custom: { name: string; description: string; permissions: Permission[] }[] = [],
): Promise<Map<string, string>> {
  const rows = [
    ...STANDARD_ROLES.map((role) => ({
      id: ids(`role:${role.key}`),
      eventId,
      name: role.name,
      isStandard: true,
      isOwner: role.isOwner,
      permissions: [...role.permissions] as string[],
    })),
    ...custom.map((role) => ({
      id: ids(`role:${role.name}`),
      eventId,
      name: role.name,
      description: role.description,
      permissions: role.permissions,
    })),
  ];
  await ctx.tx.insert(roles).values(rows);
  return new Map(rows.map((row) => [row.name, row.id]));
}

export interface MemberSpec {
  key: string;
  user: SeededUser;
  /** Role names, each optionally limited to sub-events. */
  roles: { role: string; subEventIds?: string[] }[];
  invitedBy: SeededUser | null;
  joinedAt: Date;
}

/** Members and their role assignments; returns member ids by key. */
export async function insertMembers(
  ctx: SeedContext,
  eventId: string,
  ids: (key: string) => string,
  roleIds: Map<string, string>,
  specs: MemberSpec[],
): Promise<Map<string, string>> {
  const { tx } = ctx;
  const memberIds = new Map<string, string>();
  for (const spec of specs) {
    const memberId = ids(`member:${spec.key}`);
    memberIds.set(spec.key, memberId);
    await tx.insert(members).values({
      id: memberId,
      eventId,
      userId: spec.user.userId,
      invitedByUserId: spec.invitedBy?.userId ?? null,
      joinedAt: spec.joinedAt,
      createdAt: spec.joinedAt,
      updatedAt: spec.joinedAt,
    });
    for (const grant of spec.roles) {
      const roleId = roleIds.get(grant.role);
      if (!roleId) throw new Error(`Seed: no role named ${grant.role}`);
      const assignmentId = ids(`assignment:${spec.key}:${grant.role}`);
      await tx.insert(roleAssignments).values({
        id: assignmentId,
        eventId,
        memberId,
        roleId,
        grantedByUserId: spec.invitedBy?.userId ?? null,
        createdAt: spec.joinedAt,
      });
      if (grant.subEventIds?.length) {
        await tx.insert(roleAssignmentScopes).values(
          grant.subEventIds.map((subEventId) => ({
            roleAssignmentId: assignmentId,
            eventId,
            subEventId,
          })),
        );
      }
    }
  }
  return memberIds;
}

export interface ActivitySpec {
  at: Date;
  /** A team member, or a guest acting through their link (label only). */
  actor: { user: SeededUser; name: string } | { label: string };
  channel?: 'app' | 'public_link' | 'system';
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}

/** Back-dated activity_log rows, so the feed has a history to show. */
export async function insertActivity(
  ctx: SeedContext,
  eventId: string,
  ids: (key: string) => string,
  entries: ActivitySpec[],
): Promise<void> {
  if (!entries.length) return;
  await ctx.tx.insert(activityLog).values(
    entries.map((entry, index) => ({
      id: ids(`activity:${index}`),
      createdAt: entry.at,
      eventId,
      actorUserId: 'user' in entry.actor ? entry.actor.user.userId : null,
      actorLabel: 'user' in entry.actor ? entry.actor.name : entry.actor.label,
      channel: entry.channel ?? ('user' in entry.actor ? 'app' : 'public_link'),
      action: `${entry.entityType}.${entry.action}`,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before ?? null,
      after: entry.after ?? null,
    })),
  );
}

export interface NotificationSpec {
  key: string;
  user: SeededUser;
  type: 'task_assigned' | 'task_due' | 'role_changed';
  data: Record<string, unknown>;
  at: Date;
  read: boolean;
  dedupeKey?: string;
}

/** In-app notifications for the bell, some already read. */
export async function insertNotifications(
  ctx: SeedContext,
  eventId: string,
  ids: (key: string) => string,
  specs: NotificationSpec[],
): Promise<void> {
  if (!specs.length) return;
  await ctx.tx.insert(notifications).values(
    specs.map((spec) => ({
      id: ids(`notification:${spec.key}`),
      userId: spec.user.userId,
      eventId,
      type: spec.type,
      payload: spec.data,
      dedupeKey: spec.dedupeKey ?? null,
      readAt: spec.read ? new Date(spec.at.getTime() + 3_600_000) : null,
      createdAt: spec.at,
    })),
  );
}

/** `days` days before now (a Date), for back-dating rows. */
export const daysAgo = (now: Date, days: number, hours = 0) =>
  new Date(now.getTime() - days * 86_400_000 - hours * 3_600_000);
