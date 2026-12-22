import { z } from 'zod';
import { HOLSTER_CHOICES, HOLSTER_SLOTS, HOLSTER_KINDS, HOLSTER_KIND_FAMILIES } from '../inventory/holster';

const decimal = z.string().regex(/^\d{1,20}$/);
export const holsterWeapon = z.object({
  record: z.string().min(1).max(128),
  family: z.enum(['blade', 'pistol', 'rifle']),
  kind: z.enum(HOLSTER_KINDS).optional(),
  slot: z.enum(HOLSTER_SLOTS),
  meshes: z.array(z.object({
    hash: decimal.refine(value => !/^0+$/.test(value)),
    appearance: z.string().max(64),
    mask: decimal,
  })).min(1).max(8),
}).refine(value => HOLSTER_CHOICES[value.family].includes(value.slot), { message: 'Invalid family slot' })
  .refine(value => value.kind === undefined || HOLSTER_KIND_FAMILIES[value.kind] === value.family, { message: 'Invalid family kind' });
export const holsterReport = z.object({
  weapons: z.array(holsterWeapon).max(3),
  drawn: z.number().int().min(0).max(2).nullable(),
}).refine(value => value.drawn === null || value.drawn < value.weapons.length, { message: 'Invalid drawn index' });
export const holsterState = z.object({ playerId: z.number().int().positive(), report: holsterReport.nullable() });
export type HolsterReport = z.infer<typeof holsterReport>;
export type HolsterState = z.infer<typeof holsterState>;
