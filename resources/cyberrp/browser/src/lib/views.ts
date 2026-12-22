/**
 * Pure helpers turning what the client script pushes (`setView`) into what
 * the screens render. Kept free of React and of the rpc so they are testable.
 */

export type TabState = 'done' | 'current' | 'todo';

export interface Tab {
  id: string;
  title: string;
  state: TabState;
}

export interface CharacterCard {
  id: number;
  firstname: string;
  lastname: string;
  /** 'YYYY-MM-DD' */
  birthdate: string;
  sex?: 'male' | 'female';
}

export interface CharactersView {
  characters: CharacterCard[];
  canCreate: boolean;
  hasDraft: boolean;
  allowDeletion: boolean;
  /** i18n key */
  error?: string;
}

export interface CreationView {
  stepId: string;
  tabs: Tab[];
  /** what the player already typed on this step (draft or completed data) */
  draft: Record<string, unknown>;
  /** sex of V's body when the client could read it (locks the Identity sex) */
  bodySex?: 'male' | 'female';
}

export type FieldErrors = Record<string, string[]>;

/** Creation steps this page draws itself; every other step is third-party. */
export const CORE_STEP_ROUTES: Record<string, string> = {
  identity: '/creation/identity',
  description: '/creation/description',
};

export const THIRD_PARTY_STEP_ROUTE = '/creation/step';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const asString = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : undefined;

export function parseLoginView(view: Record<string, unknown>): {
  error?: string;
} {
  const error = asString(view.error);
  return error ? { error } : {};
}

export function parseCharactersView(
  view: Record<string, unknown>,
): CharactersView {
  const characters: CharacterCard[] = [];
  if (Array.isArray(view.characters)) {
    for (const raw of view.characters) {
      if (!isRecord(raw) || typeof raw.id !== 'number') continue;
      characters.push({
        id: raw.id,
        firstname: asString(raw.firstname) ?? '',
        lastname: asString(raw.lastname) ?? '',
        birthdate: asString(raw.birthdate) ?? '',
        ...(raw.sex === 'male' || raw.sex === 'female' ? { sex: raw.sex } : {}),
      });
    }
  }
  const error = asString(view.error);
  return {
    characters,
    canCreate: view.canCreate === true,
    hasDraft: view.hasDraft === true,
    allowDeletion: view.allowDeletion === true,
    ...(error ? { error } : {}),
  };
}

/** `done` before the current step, `todo` after it; explicit states are kept. */
export function deriveTabs(rawTabs: unknown, stepId: string): Tab[] {
  if (!Array.isArray(rawTabs)) return [];
  const entries = rawTabs.filter(isRecord).filter((t) => typeof t.id === 'string');
  const currentIndex = entries.findIndex((t) => t.id === stepId);
  return entries.map((t, index) => {
    const explicit = t.state;
    const state: TabState =
      explicit === 'done' || explicit === 'current' || explicit === 'todo'
        ? explicit
        : currentIndex < 0
          ? 'todo'
          : index < currentIndex
            ? 'done'
            : index === currentIndex
              ? 'current'
              : 'todo';
    return {
      id: t.id as string,
      title: asString(t.title) ?? (t.id as string),
      state,
    };
  });
}

/** `view` is `{ stepId, payload }` as pushed by the client script. */
export function parseCreationView(view: Record<string, unknown>): CreationView {
  const stepId = asString(view.stepId) ?? '';
  const payload = isRecord(view.payload) ? view.payload : {};
  return {
    stepId,
    tabs: deriveTabs(payload.tabs, stepId),
    draft: isRecord(payload.draft) ? payload.draft : {},
    ...(payload.bodySex === 'male' || payload.bodySex === 'female'
      ? { bodySex: payload.bodySex }
      : {}),
  };
}

/**
 * The client navigates to `/creation` whatever the step; the page picks the
 * route of the step. Other routes pass through.
 */
export function resolveRoute(
  path: string,
  view: Record<string, unknown>,
): string {
  if (path !== '/creation') return path;
  const { stepId } = parseCreationView(view);
  return CORE_STEP_ROUTES[stepId] ?? THIRD_PARTY_STEP_ROUTE;
}

/**
 * True when `next` is the Identity view `prev` already shows, only learning
 * the body sex: the page applies it in place instead of restarting the form.
 */
export function isBodySexUpdate(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): boolean {
  const a = parseCreationView(prev);
  const b = parseCreationView(next);
  return a.stepId === 'identity' && b.stepId === 'identity' && a.bodySex !== b.bodySex;
}

export function formatClock(hours: number, minutes: number): string {
  const h = Math.min(23, Math.max(0, Math.trunc(hours)));
  const m = Math.min(59, Math.max(0, Math.trunc(minutes)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export type WeatherKind =
  | 'clear'
  | 'cloudy'
  | 'rain'
  | 'fog'
  | 'smog'
  | 'storm'
  | 'unknown';

/** Maps a game weather state name (e.g. `24h_weather_light_rain`) to a kind. */
export function weatherKind(name: string | undefined): WeatherKind {
  const n = (name ?? '').toLowerCase();
  if (!n) return 'unknown';
  if (/storm|thunder|sandstorm/.test(n)) return 'storm';
  if (/rain|pouring|drizzle/.test(n)) return 'rain';
  if (/smog|toxic|pollution/.test(n)) return 'smog';
  if (/fog|mist|haze/.test(n)) return 'fog';
  if (/cloud|overcast|sunny_clouds/.test(n)) return 'cloudy';
  if (/sun|clear|fair/.test(n)) return 'clear';
  return 'unknown';
}

/** The zero-padded number shown before a tab title: `01`, `02`... */
export const tabNumber = (index: number): string =>
  String(index + 1).padStart(2, '0');

/** Digits typed into the birth date field, shown as `YYYY-MM-DD`. */
export function maskBirthdate(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)];
  return parts.filter((p) => p.length > 0).join('-');
}

/**
 * Steps of the character creation, in display order, with the position the
 * "Étape X/4" indicator shows. The origins step (order 20) keeps its place
 * even before it is built; the Description step of the core (order 90) comes
 * after the outfit and is not part of the count.
 */
export const CREATION_STEPS: readonly { id: string; index: number }[] = [
  { id: 'identity', index: 1 },
  { id: 'origin', index: 2 },
  { id: 'appearance', index: 3 },
  { id: 'outfit', index: 4 },
];

/** Number of steps of the creation flow: identity, origins, appearance, outfit. */
export const CREATION_STEP_COUNT = 4;

export interface StepCounter {
  /** 1-based position of the step in the creation flow */
  index: number;
  total: number;
}

/**
 * Position of `stepId` in the creation flow, or null when the step is not one
 * of the counted ones (the Description step of the core, for instance).
 */
export function stepCounter(stepId: string): StepCounter | null {
  const step = CREATION_STEPS.find((s) => s.id === stepId);
  if (!step) return null;
  return { index: step.index, total: CREATION_STEP_COUNT };
}

/** i18n key of the message under an invalid creation field. */
export function fieldErrorKey(field: string): string {
  switch (field) {
    case 'firstname':
    case 'lastname':
      return 'creation.error_name';
    case 'birthdate':
      return 'creation.error_birthdate';
    case 'sex':
      return 'creation.error_sex';
    case 'description':
      return 'creation.error_description';
    default:
      return 'creation.invalid';
  }
}
