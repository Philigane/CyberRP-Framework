import { z } from 'zod';
import { emotes, type EmoteId } from '../../../shared/emotes';

export const emoteId = z.enum(Object.keys(emotes) as EmoteId[]);
export const emoteSelection = z.union([emoteId, z.object({ emote: emoteId, loop: z.literal(true) })]).nullable();
export const emoteState = z.object({
  playerId: z.number().int().positive(),
  emote: emoteId.nullable(),
  loop: z.boolean().optional(),
});
