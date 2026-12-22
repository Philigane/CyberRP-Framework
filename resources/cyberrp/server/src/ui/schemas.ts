import { localizedText } from '../i18n/localized-schema';
import { z } from 'zod';
import type {
  MenuDef,
  MenuItem,
  MenuResult,
  MenuValues,
} from '../../../shared/ui';
import {
  MENU_MAX_DEPTH,
  MENU_MAX_ITEMS,
  NOTIFICATION_MAX_MS,
  NOTIFICATION_MIN_MS,
  NOTIFICATION_TEXT_MAX,
  NOTIFICATION_TONES,
  TEXT_ITEM_MAX,
} from '../../../shared/ui';
import { optional } from '../rpc/schema';

/**
 * Lot 9: what resources give the core (notifications, help prompts, menus)
 * and what crosses the network once resolved in the player's language.
 */

/** A resource text: a string, or one per language. */
export const uiTextSchema = z.union([
  z.string().min(1).max(200),
  localizedText(200),
]);

export const toneSchema = z.enum(NOTIFICATION_TONES);

/** A notification as a resource gives it. */
export const notificationSchema = z.object({
  text: uiTextSchema,
  title: uiTextSchema.optional(),
  tone: toneSchema.optional(),
  durationMs: z
    .number()
    .int()
    .min(NOTIFICATION_MIN_MS)
    .max(NOTIFICATION_MAX_MS)
    .optional(),
});

/** A notification sent to the client, already in the player's language. */
export const resolvedNotificationSchema = z.object({
  text: z.string().min(1).max(NOTIFICATION_TEXT_MAX),
  title: optional(z.string().min(1).max(200)),
  tone: toneSchema,
  durationMs: z
    .number()
    .int()
    .min(NOTIFICATION_MIN_MS)
    .max(NOTIFICATION_MAX_MS),
});

/** The `notifications` config sent to the client (see UiConfig). */
export const uiConfigSchema = z.object({
  maxNotifications: z.number().int().min(1).max(5),
  defaultSeconds: z.number().min(1).max(30),
});

/** A help prompt: the key of an action, or a raw `IK_…` key. */
export const helpSchema = z
  .object({
    action: z.string().min(1).max(128).optional(),
    key: z
      .string()
      .regex(/^IK_[A-Za-z0-9_]{1,32}$/)
      .optional(),
    text: uiTextSchema,
  })
  .refine(
    (h) => h.action !== undefined || h.key !== undefined,
    'a help needs an action or a key',
  );

const itemBase = {
  id: z.string().min(1).max(64),
  label: uiTextSchema,
  description: uiTextSchema.optional(),
  disabled: z.boolean().optional(),
};
const finite = z.number().finite();

export const menuItemSchema: z.ZodType<MenuItem> = z.lazy(() =>
  z.discriminatedUnion('kind', [
    z.object({
      ...itemBase,
      kind: z.literal('button'),
      right: uiTextSchema.optional(),
    }),
    z.object({
      ...itemBase,
      kind: z.literal('submenu'),
      menu: menuLevelSchema,
    }),
    z.object({ ...itemBase, kind: z.literal('toggle'), value: z.boolean() }),
    z
      .object({
        ...itemBase,
        kind: z.literal('choice'),
        options: z
          .array(
            z.object({ value: z.string().min(1).max(64), label: uiTextSchema }),
          )
          .min(1)
          .max(50),
        value: z.string().max(64),
      })
      .refine(
        (i) => i.options.some((o) => o.value === i.value),
        'the value must be one of the options',
      ),
    z
      .object({
        ...itemBase,
        kind: z.literal('number'),
        min: finite,
        max: finite,
        step: z.number().finite().positive().optional(),
        value: finite,
      })
      .refine(
        (i) => i.min <= i.value && i.value <= i.max,
        'the value must lie between min and max',
      ),
    z
      .object({
        ...itemBase,
        kind: z.literal('text'),
        max: z.number().int().min(1).max(TEXT_ITEM_MAX),
        value: z.string().max(TEXT_ITEM_MAX),
      })
      .refine((i) => i.value.length <= i.max, 'the value is longer than max'),
  ]),
);

const menuLevelSchema: z.ZodType<MenuDef> = z.lazy(() =>
  z
    .object({
      title: uiTextSchema,
      subtitle: uiTextSchema.optional(),
      items: z.array(menuItemSchema).min(1).max(MENU_MAX_ITEMS),
    })
    .refine(
      (m) => new Set(m.items.map((i) => i.id)).size === m.items.length,
      'item ids must be unique',
    ),
);

const depth = (def: MenuDef): number =>
  1 +
  Math.max(
    0,
    ...def.items.map((i) => (i.kind === 'submenu' ? depth(i.menu) : 0)),
  );

/** A menu: 1 to 100 items per level, sub-menus nested 5 deep at most. */
export const menuDefSchema: z.ZodType<MenuDef> = menuLevelSchema.refine(
  (def) => depth(def) <= MENU_MAX_DEPTH,
  `sub-menus nest ${MENU_MAX_DEPTH} deep at most`,
);

export const menuValuesSchema: z.ZodType<MenuValues> = z
  .record(
    z.string().min(1).max(64),
    z.union([z.boolean(), finite, z.string().max(TEXT_ITEM_MAX)]),
  )
  .refine((v) => Object.keys(v).length <= 500, 'too many values');

export const menuResultSchema: z.ZodType<MenuResult> = z.union([
  z.object({ item: z.string().min(1).max(64), values: menuValuesSchema }),
  z.object({ closed: z.enum(['player', 'busy', 'gone']) }),
]);

const token = z.number().int().positive();
/** server -> client: a menu to draw, already in the player's language */
export const menuOpenSchema = z.object({ token, def: menuDefSchema });
export const menuTokenSchema = z.object({ token });
/** client -> server: how a server menu ended */
export const menuReplySchema = z.object({ token, result: menuResultSchema });
/** page -> client: a button chosen or a value changed */
export const menuPickSchema = z.object({
  token,
  item: z.string().min(1).max(64),
  values: menuValuesSchema,
});

export const inputOptionsSchema = z.object({
  title: uiTextSchema,
  label: uiTextSchema,
  max: z.number().int().min(1).max(TEXT_ITEM_MAX).optional(),
  numeric: z.boolean().optional(),
});
export const confirmOptionsSchema = z.object({
  title: uiTextSchema,
  text: uiTextSchema,
});
