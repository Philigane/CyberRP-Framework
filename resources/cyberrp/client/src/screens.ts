import type { MpClient } from '@cybermp/client-types';
import type { LocaleState } from '../../shared/locale';
import type { AdminFlightState } from '../../server/src/admin/commands';

/** What screens.ts needs from the browser page (see rpc/browser.ts). */
export interface PageLike {
  navigate(path: string): void;
  setView(view: Record<string, unknown>): void;
  setAdminFlight(flight: AdminFlightState): void;
  setAdminGodmode(enabled: boolean): void;
  setLocale(state: LocaleState): void;
  creationError(e: { key: string; fields?: Record<string, string[]> }): void;
  draftRestored(): void;
}

export const CONNECTING_ROUTE = '/connecting';
export const NO_ROUTE = '/';

/** Steps whose form the cyberrp page draws; any other step has its own interface. */
export const CORE_STEPS: ReadonlySet<string> = new Set([
  'identity',
  'description',
]);

export interface ScreenState {
  route: string;
  view: Record<string, unknown>;
  locale: LocaleState | undefined;
}

/**
 * Shows and hides the cyberrp page, owns its focus and pushes the current
 * route to it. The page only exists once `domReady` fired for this resource,
 * so the state is kept and pushed again then (a reload of the page, or a
 * route chosen before it loaded, are both covered).
 *
 * `mp.cef.setFocus` is per resource: it only focuses this resource's page.
 */
export function createScreens(
  mp: Pick<MpClient, 'cef'>,
  page: PageLike,
  log: (message: string, error?: unknown) => void = () => {},
) {
  const state: ScreenState = {
    route: CONNECTING_ROUTE,
    view: {},
    locale: undefined,
  };
  let ready = false;
  let focused = false;

  const guard = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch (err) {
      log(`CyberRP: pushing ${what} to the page failed`, err);
    }
  };

  const setFocus = (focus: boolean): void => {
    if (focus === focused) return;
    focused = focus;
    guard('focus', () => mp.cef.setFocus(focus, focus));
  };

  const push = (): void => {
    if (!ready) return;
    if (state.locale)
      guard('locale', () => page.setLocale(state.locale as LocaleState));
    guard('view', () => page.setView(state.view));
    guard('route', () => page.navigate(state.route));
  };

  const show = (
    route: string,
    view: Record<string, unknown>,
    interactive: boolean,
  ): void => {
    state.route = route;
    state.view = view;
    setFocus(interactive);
    push();
  };

  return {
    state,
    /** the cyberrp page finished loading */
    onPageReady(): void {
      ready = true;
      push();
    },
    /** the "connecting to the server" screen, shown until the first order of the server */
    showConnecting: () => show(CONNECTING_ROUTE, {}, false),
    showLogin: (view: { error?: string }) => show('/login', { ...view }, true),
    showCharacters: (view: Record<string, unknown>) =>
      show('/characters', view, true),
    showCreation: (view: {
      stepId: string;
      payload: Record<string, unknown>;
    }) =>
      // a third-party step draws and focuses its own page: the core lets go
      show('/creation', { ...view }, CORE_STEPS.has(view.stepId)),
    /** gameplay: the page shows nothing and gives the focus back */
    hide: () => show(NO_ROUTE, {}, false),
    showEmotes: (emote: string | null, emoteLoop = false, consumables = true) =>
      show(NO_ROUTE, { emoteMenu: true, emote, emoteLoop, ...(consumables ? {} : { consumables }) }, true),
    showShowcase: (shortcut: number) => show(NO_ROUTE, { showcase: true, shortcut }, true),
    closeShowcase() {
      if (state.view.showcase === true) show(NO_ROUTE, {}, false);
    },
    showKeybinds: () => show(NO_ROUTE, { keybinds: true }, true),
    closeKeybinds() {
      if (state.view.keybinds !== undefined) show(NO_ROUTE, {}, false);
    },
    closeEmotes() {
      if (state.view.emoteMenu === true) show(NO_ROUTE, {}, false);
    },
    /** lot 6 windows: face-to-face menu, proposal, organisations panel */
    showJobs: (jobs: Record<string, unknown>) => show(NO_ROUTE, { jobs }, true),
    closeJobs() {
      if (state.view.jobs !== undefined) show(NO_ROUTE, {}, false);
    },
    /** lot 8: the trunk of an owned vehicle */
    showTrunk: (plate: string) => show(NO_ROUTE, { trunk: plate }, true),
    closeTrunk() {
      if (state.view.trunk !== undefined) show(NO_ROUTE, {}, false);
    },
    /** lot 9: the generic menu of resources (`view.uiMenu`) */
    showUiMenu: (menu: { token: number; def: unknown }) => show(NO_ROUTE, { uiMenu: menu }, true),
    closeUiMenu() {
      if (state.view.uiMenu !== undefined) show(NO_ROUTE, {}, false);
    },
    /** the RP inventory screen, drawn over the game */
    showInventory: () => show(NO_ROUTE, { inventoryMenu: true }, true),
    closeInventory() {
      if (state.view.inventoryMenu === true) show(NO_ROUTE, {}, false);
    },
    /** while the inventory is open: 'game' gives the mouse and keyboard to the game, 'screen' takes them back */
    setInventoryInput(mode: 'screen' | 'game'): void {
      if (state.view.inventoryMenu !== true) return;
      setFocus(mode === 'screen');
    },
    /** the holo map, drawn by the page over the game */
    showHoloMap: () => show(NO_ROUTE, { holoMap: true }, true),
    closeHoloMap() {
      if (state.view.holoMap === true) show(NO_ROUTE, {}, false);
    },
    /** while the holo map is open: 'game' gives the mouse and keyboard to the game, 'screen' takes them back */
    setHoloMapInput(mode: 'screen' | 'game'): void {
      if (state.view.holoMap !== true) return;
      setFocus(mode === 'screen');
    },
    showAdmin: (flight: AdminFlightState, godmode = false) =>
      show(NO_ROUTE, { adminMenu: true, ...flight, godmode }, true),
    setAdminFlight(flight: AdminFlightState) {
      if (state.view.adminMenu !== true) return;
      state.view = { ...state.view, ...flight };
      if (ready) guard('admin flight state', () => page.setAdminFlight(flight));
    },
    setAdminGodmode(enabled: boolean) {
      if (state.view.adminMenu !== true) return;
      state.view = { ...state.view, godmode: enabled };
      if (ready)
        guard('admin Godmode state', () => page.setAdminGodmode(enabled));
    },
    closeAdmin() {
      if (state.view.adminMenu === true) show(NO_ROUTE, {}, false);
    },
    /** lets go of the mouse and keyboard, e.g. before a third-party step takes the focus */
    releaseFocus: () => setFocus(false),
    setLocale(locale: LocaleState): void {
      state.locale = locale;
      if (ready) guard('locale', () => page.setLocale(locale));
    },
    creationError(e: { key: string; fields?: Record<string, string[]> }): void {
      if (ready) guard('creation error', () => page.creationError(e));
    },
    draftRestored(): void {
      if (ready) guard('draft notice', () => page.draftRestored());
    },
  };
}

export type Screens = ReturnType<typeof createScreens>;
