import { z } from 'zod';
import { interactions, type PlaceKind } from '../../../shared/interactions';

export const interactionPlace = z.object({
  kind: z.enum(Object.keys(interactions.places) as PlaceKind[]),
  x: z.number().finite(), y: z.number().finite(), z: z.number().finite(), yaw: z.number().finite(),
});
export const interactionState = z.object({
  playerId: z.number().int().positive(), place: interactionPlace.nullable(), smoking: z.boolean().optional(),
});

export const upperBodyKind = z.enum(['eat', 'drink', 'outfit']);
export const upperBodyUpdate = z.object({
  playerId: z.number().int().positive(), kind: upperBodyKind, stopped: z.boolean().optional(), startedAt: z.number().int().nonnegative(),
});
export type UpperBodyUpdate = z.infer<typeof upperBodyUpdate>;
