import { z } from 'zod';
import { maxCallbackPayload } from '../../../shared/callbacks';

export const callbackPayload = z.string().max(maxCallbackPayload);
export const callbackInput = z.object({
  owner: z.string().max(64), name: z.string().max(64), payload: callbackPayload,
});
