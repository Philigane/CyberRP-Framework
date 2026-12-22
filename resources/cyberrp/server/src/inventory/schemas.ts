import { outfitName } from '../outfit/model';
import { HOLSTER_SLOTS } from './holster';
import { z } from 'zod';
import { optional } from '../rpc/schema';
const item = z.string().min(1).max(256);
const id = z.number().int().refine(n => n !== 0, 'Invalid entry id');
const quantity = z.number().int().positive().max(0xffffffff);
const part = z.object({ slot: item, item });
const stamp = { spawnId: z.number().int().positive(), seq: z.number().int().positive() };
export const reportSchema = z.discriminatedUnion('kind', [
  z.object({ ...stamp, kind: z.literal('loot'), item, n: quantity, quality: optional(item), parts: optional(z.array(part).max(64)) }),
  z.object({ ...stamp, kind: z.literal('pickup'), item, n: quantity, quality: optional(item), parts: optional(z.array(part).max(64)) }),
  z.object({ ...stamp, kind: z.literal('consumed'), item, n: z.literal(1) }),
  z.object({ ...stamp, kind: z.literal('ammoSpent'), item, n: quantity }),
  z.object({ ...stamp, kind: z.literal('equip'), entryId: id, slot: z.enum(['1', '2', '3']).nullable() }),
  z.object({ ...stamp, kind: z.literal('groundTake'), pileId: z.number().int().positive(), item, n: quantity }),
  z.object({ ...stamp, kind: z.literal('area'), item, area: z.string().regex(/^[a-zA-Z_]{1,64}$/) }),
]);
const selection = { entryId: optional(id), item: optional(item), n: quantity };
export const uiActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('outfitCreate'), name: outfitName }),
  z.object({ action: z.literal('outfitRename'), entryId: id, name: outfitName }),
  z.object({ action: z.literal('wear'), entryId: id }),
  z.object({ action: z.literal('unwear'), entryId: id }),
  z.object({ action: z.literal('equip'), entryId: id, slot: z.number().int().min(1).max(3) }),
  z.object({ action: z.literal('unequip'), entryId: id }),
  z.object({ action: z.literal('holster'), entryId: id, slot: z.enum(HOLSTER_SLOTS), swap: optional(z.object({ entryId: id, slot: z.enum(HOLSTER_SLOTS) })).optional() }),
  z.object({ action: z.literal('quickSet'), slot: z.enum(['heal', 'throw']), item: item.nullable() }),
  z.object({ action: z.literal('use'), entryId: id }),
  z.object({ action: z.literal('give'), targetId: z.number().int().positive(), ...selection }),
  z.object({ action: z.literal('drop'), ...selection }),
  z.object({ action: z.literal('pickupGround'), pileId: z.number().int().positive() }),
]).refine(a => !('n' in a) || (a.entryId !== undefined) !== (a.item !== undefined), 'Select exactly one entry or item');
export type UiAction = z.infer<typeof uiActionSchema>;
export const resultSchema = z.union([z.object({ ok: z.literal(true) }), z.object({ ok: z.literal(false), reason: z.string() })]);
const hudSlot = z.object({ item: item.nullable(), quantity: z.number().int().nonnegative() });
export const mirrorSchema = z.object({
  spawnId: z.number().int().positive(),
  weapons: z.array(z.object({ entryId: id, item, quality: z.string().nullable(), parts: z.array(part), slot: z.string(), holster: z.enum(HOLSTER_SLOTS).nullable() })),
  worn: z.array(z.object({ entryId: id, item, area: z.string() })),
  owned: z.array(z.object({ item, holster: z.enum(HOLSTER_SLOTS).nullable() })).max(24),
  quick: z.object({ heal: z.object({ item, quantity }).nullable(), throw: z.object({ item, quantity }).nullable() }),
  hud: z.object({ heal: hudSlot, throw: hudSlot }),
  ammo: z.array(z.object({ item, quantity })), money: z.literal(0),
});
export const entrySchema = z.object({ id, item, quantity, quality: z.string().nullable(), parts: z.array(part),
  worn: z.boolean(), equipSlot: z.string().nullable(), metadata: z.record(z.string(), z.json()).nullable(),
  /** clothing area of a clothing piece, absent for any other item */
  area: z.string().optional() });
export const groundItemSchema = z.object({ item, quantity, quality: z.string().nullable(),
  parts: z.array(part), metadata: z.record(z.string(), z.json()).nullable() });
export type GroundItem = z.infer<typeof groundItemSchema>;
export const groundPileSchema = z.object({ id: z.number().int().positive(),
  x: z.number(), y: z.number(), z: z.number(), dimension: z.number().int(), items: z.array(groundItemSchema) });
export type GroundPile = z.infer<typeof groundPileSchema>;
export const viewSchema = z.object({
  entries: z.array(entrySchema), weight: z.number().nonnegative(), max: z.number().nonnegative(),
  quick: z.object({ heal: item.nullable(), throw: item.nullable() }),
  ground: z.array(groundPileSchema),
  nearby: z.array(z.object({ id: z.number().int().positive(), name: z.string() })),
  /** category and RP labels of every item the view names; game items take their name from the game */
  catalog: z.record(item, z.object({
    category: z.enum(['weapon', 'clothing', 'consumable', 'ammo', 'money', 'misc']),
    weight: z.number().nonnegative().optional(),
    description: z.record(z.string(), z.string()).optional(),
    effect: z.object({ hunger: z.number().optional(), thirst: z.number().optional(), health: z.boolean().optional() }).optional(),
    labels: optional(z.record(z.string(), z.string())),
  })),
});
export type InvView = z.infer<typeof viewSchema>;
export const actionReplySchema = z.object({ result: resultSchema, view: viewSchema });
