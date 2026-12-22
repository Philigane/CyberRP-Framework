import type { HolsterFamily } from '../../../server/src/inventory/holster';
import type { LoadingScreenOptions, NotificationTone } from '@cyberrp/sdk/types';
import type { HoloDestination, HoloPin, HoloPose } from '../../../shared/holo-map';
import type { ScreenTag } from '../../../shared/player-tags';
import type { Announcement } from '../../../shared/admin-tools';
import type { ShownHelp } from '../../../shared/ui';
import type { VoiceRange } from '../../../shared/voice-range';
import { proxy } from 'valtio';
import { type Locale, setServerTexts } from '../i18n';
import type { LocaleInfo, LocaleState } from '../../../shared/locale';
import { setFallbackLocale } from '../../../shared/ui';
import { type FieldErrors, isBodySexUpdate } from '../lib/views';

/** What the heal and throwable quick slots hold, `item` null when empty or none left. */
export interface QuickItems { heal: { item: string | null; quantity: number }; throw: { item: string | null; quantity: number } }

/** What the client script pushes to the holo map while it is open. */
export interface HoloMapState {
  pose: HoloPose | null;
  pins: HoloPin[];
  destination: HoloDestination;
  /** `game`: CTRL handed the mouse to the game, the map only shows */
  inputMode: 'screen' | 'game';
}

/** Lot 9: a notification on screen. `i18n`: `text` is a translation key of the page. */
export interface ShownNotification {
  id: number;
  text: string;
  title?: string;
  tone: NotificationTone;
  durationMs: number;
  i18n?: boolean;
}

/** Lot 9: notifications shown at once until the server sends `notifications.max`. */
export const MAX_NOTIFICATIONS = 5;

/** State pushed by the client script (and a few local flags of the screens). */
export interface UiState {
  locale: Locale;
  /** the server's default language: fallback of multi-language contents */
  defaultLocale: Locale;
  /** languages offered at login (empty until the server says) */
  locales: LocaleInfo[];
  /** bumped when the server sends texts, so translated screens redraw */
  textsVersion: number;
  /** raw payload of the last `setView`; the routes parse the part they need */
  view: Record<string, unknown>;
  /** bumped on every `setView`, so a screen can reset its local form state */
  viewVersion: number;
  screenVersion: number;
  clock: { hours: number; minutes: number; weather?: string } | undefined;
  /** last `creationError`: an i18n key and the invalid fields */
  creationError: { key: string; fields: FieldErrors } | undefined;
  /** the unfinished character was just restored */
  draftRestored: boolean;
  /** lot 9: stacked notifications, the newest first */
  notifications: ShownNotification[];
  /** F7: the admin announcements waiting, the first one is on screen */
  announcements: Announcement[];
  needs: import('../../../shared/needs').NeedsView | null;
  death: import('../../../shared/death').DeathView | null;
  outfitProgress: import('../../../shared/outfit').OutfitProgress | null;
  /** lot 9: `notifications.max` of the server config */
  maxNotifications: number;
  playerTags: ScreenTag[];
  /** voice range shown on the HUD, `null` while no character is in game */
  voiceRange: VoiceRange | null;
  /** quick items shown by the HUD, `null` when no character is in game */
  quickItems: QuickItems | null;
  holsterFamilies: Record<string, HolsterFamily>;
  loadingScreen: LoadingScreenOptions | null;
  pendingLoading: LoadingScreenOptions | null;
  adminPosition: { local: string; remote: string } | undefined;
  holoMap: HoloMapState;
  /** lot 6: the close view of a terminal computer is on, the page shows « C Quitter » */
  closeView: boolean;
  /** lot 9: « key + text » prompts pushed by the client */
  helps: ShownHelp[];
}

export const ui = proxy<UiState>({
  locale: 'fr',
  defaultLocale: 'fr',
  locales: [],
  textsVersion: 0,
  view: {},
  viewVersion: 0,
  screenVersion: 0,
  clock: undefined,
  creationError: undefined,
  draftRestored: false,
  notifications: [],
  announcements: [],
  needs: null,
  death: null,
  outfitProgress: null,
  maxNotifications: MAX_NOTIFICATIONS,
  adminPosition: undefined,
  playerTags: [],
  voiceRange: null,
  quickItems: null,
  holsterFamilies: {},
  loadingScreen: null,
  pendingLoading: null,
  holoMap: { pose: null, pins: [], destination: null, inputMode: 'screen' },
  closeView: false,
  helps: [],
});

let nextNotification = 1;
let draftTimer: ReturnType<typeof setTimeout> | undefined;
let announcementTimer: ReturnType<typeof setTimeout> | undefined;

/** How long one announcement stays on screen. */
export const ANNOUNCEMENT_MS = 8000;
function startAnnouncementTimer() {
  announcementTimer = setTimeout(() => uiActions.dismissAnnouncement(), ANNOUNCEMENT_MS);
}

export const uiActions = {
  setLocale(state: LocaleState) {
    setServerTexts(state.locale, state.texts);
    setFallbackLocale(state.defaultLocale);
    ui.locale = state.locale;
    ui.defaultLocale = state.defaultLocale;
    if (state.locales.length > 0) ui.locales = state.locales;
    ui.textsVersion += 1;
  },
  /** the player picked a language: the page switches at once, the server's texts follow */
  pickLocale(locale: Locale) {
    ui.locale = locale;
  },
  setView(view: Record<string, unknown>) {
    if (isBodySexUpdate(ui.view as Record<string, unknown>, view)) {
      // typed values stay: the form is not remounted
      ui.view = view;
      return;
    }
    ui.view = view;
    ui.adminPosition = undefined;
    ui.viewVersion += 1;
    ui.creationError = undefined;
  },
  setClock(clock: UiState['clock']) {
    ui.clock = clock;
  },
  setCreationError(error: { key: string; fields?: FieldErrors }) {
    ui.creationError = { key: error.key, fields: error.fields ?? {} };
  },
  clearCreationError() {
    ui.creationError = undefined;
  },
  clearFieldError(field: string) {
    const current = ui.creationError;
    if (!current || !(field in current.fields)) return;
    const { [field]: _removed, ...rest } = current.fields;
    ui.creationError = { key: current.key, fields: rest };
  },
  /** Lot 9: stacks a notification on top; the oldest leaves past the limit. */
  pushNotification(n: Omit<ShownNotification, 'id'>): number {
    const id = nextNotification++;
    ui.notifications = [{ ...n, id }, ...ui.notifications].slice(0, ui.maxNotifications);
    setTimeout(() => uiActions.dismissNotification(id), n.durationMs);
    return id;
  },
  /** F7: queues an admin announcement; one shows at a time, the next waits its turn. */
  pushAnnouncement(a: Announcement) {
    ui.announcements = [...ui.announcements, a];
    if (ui.announcements.length === 1) startAnnouncementTimer();
  },
  /** The announcement on screen is done: the next one, if any, takes its place. */
  dismissAnnouncement() {
    if (announcementTimer) clearTimeout(announcementTimer);
    announcementTimer = undefined;
    ui.announcements = ui.announcements.slice(1);
    if (ui.announcements.length > 0) startAnnouncementTimer();
  },
  dismissNotification(id: number) {
    if (ui.notifications.some((n) => n.id === id)) ui.notifications = ui.notifications.filter((n) => n.id !== id);
  },
  /** A short message of the page (an i18n key), shown as a notification. */
  setNotice(key: string, durationMs = 4000, tone: NotificationTone = 'info') {
    uiActions.pushNotification({ text: key, i18n: true, tone, durationMs });
  },
  /** shows the "draft restored" notice for a few seconds */
  noticeDraftRestored(durationMs = 6000) {
    ui.draftRestored = true;
    if (draftTimer) clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      ui.draftRestored = false;
    }, durationMs);
  },
};
