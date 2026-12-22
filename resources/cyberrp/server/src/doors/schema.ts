import { z } from 'zod';
import { doorHash } from './hash';

export const doorRequest = z.object({ hash: doorHash });
export const doorState = z.enum(['open', 'closed']);
export const doorPosition = z.object({ x: z.number(), y: z.number(), z: z.number() });
export const doorResult = z.union([
  z.object({ ok: z.literal(true), state: doorState }),
  z.object({ ok: z.literal(false), reason: z.enum(['unknown', 'denied', 'far']) }),
]);
export const doorSync = z.object({
  sharedKey: z.boolean(),
  items: z.array(doorRequest.extend({ position: doorPosition, state: doorState, allowed: z.boolean() })),
  config: z.object({
    toggleKey: z.string(),
    range: z.number().positive(),
    refreshSeconds: z.number().positive(),
    refreshRadius: z.number().positive(),
  }),
  prompts: z.object({ open: z.string(), close: z.string() }),
});
export type DoorSyncMessage = z.infer<typeof doorSync>;

export const doorTarget = doorRequest.extend({ position: doorPosition });
const uint = z.number().int().min(0).max(0xffffffff);
const kind = z.enum(['character', 'organization']);
const door = doorTarget.extend({
  label: z.string().max(64),
  owner: z.object({ kind, id: uint.positive() }),
  minRank: uint,
  state: doorState,
});
export const adminDoorAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('doors.aimed'), target: doorTarget.nullable() }),
  doorRequest.extend({
    action: z.literal('doors.assign'),
    label: z.string().trim().max(64).default(''),
    ownerKind: kind,
    ownerId: uint.positive(),
    minRank: uint.default(0),
  }),
  doorRequest.extend({ action: z.literal('doors.unassign') }),
  doorRequest.extend({ action: z.literal('doors.setState'), state: doorState }),
  z.object({ action: z.literal('doors.near'), radius: z.number().positive().max(200) }),
]);
export const adminDoorRefusal = z.enum(['notAllowed', 'noTarget', 'far', 'characterNotFound', 'orgNotFound', 'notAssigned']);
export const adminDoorResult = z.object({
  ok: z.boolean(),
  /** Why the action was refused, shown to the admin. */
  reason: adminDoorRefusal.optional(),
  /** The admin's own character, offered as the default owner. */
  self: z.number().int().optional(),
  target: doorTarget.nullable().optional(),
  assigned: door.nullable().optional(),
  rows: z.array(door.extend({ ownerName: z.string(), distance: z.number() })).optional(),
});
export type AdminDoorAction = z.infer<typeof adminDoorAction>;
export type AdminDoorResult = z.infer<typeof adminDoorResult>;
