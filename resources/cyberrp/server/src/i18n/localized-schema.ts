import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import { z } from 'zod';

/** A text in one or more languages (`{ fr, en }`, `{ fr, en, de }`…), each `max` characters at most. */
export const localizedText = (max: number) =>
  z
    .record(z.string().regex(LOCALE_CODE), z.string().min(1).max(max))
    .refine((r) => Object.keys(r).length > 0, 'expected at least one language');
