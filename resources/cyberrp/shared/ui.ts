import { coreUiText } from './core-texts';
/**
 * Lot 9: shapes shared by the server, the client script and the page for
 * menus, notifications, help prompts and key actions. The public types live
 * in the SDK; this file re-exports them and adds pure helpers.
 */
import { pickText } from './locale';
import type {
  ConfirmOptions,
  InputOptions,
  Locale,
  MenuDef,
  MenuItem,
  MenuValue,
  MenuValues,
  UiNotification,
  UiText,
} from '../../../libs/cyberrp-sdk/src/types';

export type {
  ActionDecl,
  ConfirmOptions,
  InputOptions,
  MenuDef,
  MenuItem,
  MenuResult,
  MenuValue,
  MenuValues,
  NotificationTone,
  UiHelp,
  UiNotification,
  UiText,
} from '../../../libs/cyberrp-sdk/src/types';

export const NOTIFICATION_TONES = [
  'info',
  'success',
  'warning',
  'error',
] as const;
export const NOTIFICATION_MIN_MS = 1000;
export const NOTIFICATION_MAX_MS = 30000;
export const MAX_HELPS = 3;
export const MENU_MAX_ITEMS = 100;
export const MENU_MAX_DEPTH = 5;
export const TEXT_ITEM_MAX = 500;

/** A notification once its texts are in the player's language. */
export interface ResolvedNotification {
  text: string;
  title?: string;
  tone: (typeof NOTIFICATION_TONES)[number];
  durationMs: number;
}

/** The `notifications` part of the server config, sent to each player. */
export interface UiConfig {
  maxNotifications: number;
  defaultSeconds: number;
}

/** A help prompt as the page draws it. */
export interface ShownHelp {
  id: string;
  keyLabel: string;
  text: string;
}

/** The server's default language: the server sets it from its config, the client and page from `setLocale`. */
let fallbackLocale: Locale = 'fr';
export function setFallbackLocale(locale: Locale): void {
  fallbackLocale = locale;
}

/**
 * A resource text in the player's language, then the server default, then
 * `en`, then any; a plain string is used as is.
 */
export function resolveText(text: UiText, locale: Locale): string {
  return pickText(text, locale, fallbackLocale);
}

/** Longest notification text drawn; a longer server message is cut. */
export const NOTIFICATION_TEXT_MAX = 1000;

const cut = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

/**
 * A notification in the player's language, with its tone and a duration kept
 * between 1 and 30 s (`defaultSeconds` when none is given).
 */
export function resolveNotification(
  n: UiNotification,
  locale: Locale,
  defaultSeconds = 5,
): ResolvedNotification {
  const asked = n.durationMs ?? defaultSeconds * 1000;
  const durationMs = Math.round(
    Math.min(
      NOTIFICATION_MAX_MS,
      Math.max(NOTIFICATION_MIN_MS, Number.isFinite(asked) ? asked : 5000),
    ),
  );
  const title =
    n.title === undefined ? undefined : cut(resolveText(n.title, locale), 200);
  return {
    text: cut(resolveText(n.text, locale), NOTIFICATION_TEXT_MAX),
    ...(title ? { title } : {}),
    tone: n.tone ?? 'info',
    durationMs,
  };
}

/** A menu with every text in the player's language (what the page draws). */
export function resolveMenu(def: MenuDef, locale: Locale): MenuDef {
  const text = (t: UiText) => resolveText(t, locale);
  const item = (i: MenuItem): MenuItem => {
    const base = {
      id: i.id,
      label: text(i.label),
      ...(i.description !== undefined
        ? { description: text(i.description) }
        : {}),
      ...(i.disabled ? { disabled: true } : {}),
    };
    switch (i.kind) {
      case 'button':
        return {
          ...base,
          kind: 'button',
          ...(i.right !== undefined ? { right: text(i.right) } : {}),
        };
      case 'submenu':
        return { ...base, kind: 'submenu', menu: resolveMenu(i.menu, locale) };
      case 'toggle':
        return { ...base, kind: 'toggle', value: i.value };
      case 'choice':
        return {
          ...base,
          kind: 'choice',
          value: i.value,
          options: i.options.map((o) => ({
            value: o.value,
            label: text(o.label),
          })),
        };
      case 'number':
        return {
          ...base,
          kind: 'number',
          min: i.min,
          max: i.max,
          value: i.value,
          ...(i.step !== undefined ? { step: i.step } : {}),
        };
      case 'text':
        return { ...base, kind: 'text', max: i.max, value: i.value };
    }
  };
  return {
    title: text(def.title),
    ...(def.subtitle !== undefined ? { subtitle: text(def.subtitle) } : {}),
    items: def.items.map(item),
  };
}

/** The value of each toggle, choice, number and text item of `def` (not its sub-menus). */
export function menuValues(def: MenuDef): MenuValues {
  const values: MenuValues = {};
  for (const i of def.items) if ('value' in i) values[i.id] = i.value;
  return values;
}

/** Every item of `def` and its sub-menus. */
export function menuItems(def: MenuDef): MenuItem[] {
  return def.items.flatMap((i) =>
    i.kind === 'submenu' ? [i, ...menuItems(i.menu)] : [i],
  );
}

/** `value` if it fits `item` (a number in range, an option, a short text), else undefined. */
export function fitMenuValue(
  item: MenuItem,
  value: unknown,
): MenuValue | undefined {
  switch (item.kind) {
    case 'toggle':
      return typeof value === 'boolean' ? value : undefined;
    case 'choice':
      return typeof value === 'string' &&
        item.options.some((o) => o.value === value)
        ? value
        : undefined;
    case 'number':
      return typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= item.min &&
        value <= item.max
        ? value
        : undefined;
    case 'text':
      return typeof value === 'string' && value.length <= item.max
        ? value
        : undefined;
    default:
      return undefined;
  }
}

/** Ids of the prefabricated input and confirm menus. */
export const INPUT_VALUE = 'value';
export const INPUT_SUBMIT = 'submit';
export const CONFIRM_YES = 'yes';
export const CONFIRM_NO = 'no';
const NUMERIC = /^-?\d+(?:[.,]\d+)?$/;

/** The menu behind `ui.input`: a text field and « Valider ». */
export function inputMenu(o: InputOptions): MenuDef {
  const max = Math.min(TEXT_ITEM_MAX, Math.max(1, Math.floor(o.max ?? 100)));
  return {
    title: o.title,
    items: [
      { kind: 'text', id: INPUT_VALUE, label: o.label, max, value: '' },
      {
        kind: 'button',
        id: INPUT_SUBMIT,
        label: coreUiText('menu.confirm'),
      },
    ],
  };
}

/** What `ui.input` returns for a submit, or undefined while the text is not acceptable (empty, or not a number). */
export function inputAnswer(
  o: InputOptions,
  values: MenuValues,
): string | undefined {
  const raw = values[INPUT_VALUE];
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return undefined;
  if (o.numeric && !NUMERIC.test(text)) return undefined;
  return o.numeric ? text.replace(',', '.') : text;
}

/** The menu behind `ui.confirm`: the question, « Oui » and « Non ». */
export function confirmMenu(o: ConfirmOptions): MenuDef {
  return {
    title: o.title,
    subtitle: o.text,
    items: [
      { kind: 'button', id: CONFIRM_YES, label: coreUiText('menu.yes') },
      { kind: 'button', id: CONFIRM_NO, label: coreUiText('menu.no') },
    ],
  };
}
