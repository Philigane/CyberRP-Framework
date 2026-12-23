import { travel } from './travel';
import { isLocaleCode } from '@cyberrp/sdk/i18n';
import { setCoreTexts } from '../../shared/core-texts';
import { setFallbackLocale } from '../../shared/ui';
import { coreUiText } from '../../shared/core-texts';
import type { PlayerPuppet } from '@cybermp/client-types/game';
import { INTERACTION_SETTINGS_META, interactionSettings } from '../../shared/interaction-settings';
import { createPlaces } from './places';
import { createEntryProbe } from './places/entry-probe';
import { createMeals, mealBlocked } from './meals';
import { createUpperBody } from './upper-body';
import { createWalkSmoking, walkSmokeBlocked } from './places/walk-smoke';
import { createSmoking } from './places/smoke';
import { createProps } from './places/props';
import { createPlacePrompt } from './places/prompt';
import { findPlace, type Ray } from './places/detect';
import { createWorkspotPlayback } from './workspots';
import type { InteractionState } from '../../shared/interactions';
import type { gameObject } from '@cybermp/client-types/game';
import { EYE_GLOW_MAP_OWNER } from '../../shared/eye-glow';
import { installEyeGlow } from './eye-glow';
import type { EyeGlowState } from '../../server/src/rpc/eye-glow-schema';
import type { HolsterFamily } from '../../server/src/inventory/holster';
import type { KeyConfig } from '../../shared/key-config';
import { registerCoreActions } from './keys/core-actions';
import { createNeedsClient } from './needs';
import { createDeathClient } from './death';
import { createGuard } from './keys/guard';
import { createKeyRegistry } from './keys/registry';
import { createKeybindsScreen } from './keys/screen';
import { createKeyStorage } from './keys/storage';
import './zod-setup';
import {
  EInputAction,
  EInputKey,
  ELoadingScreenState,
  EquipmentManipulationAction,
} from '@cybermp/client-types/enums';
import { describeError } from '@cyberrp/sdk/describe-error';
import { loadingEvents } from '@cyberrp/sdk/loading-events';
import type { LoadingTicket, Locale, Vector3 } from '@cyberrp/sdk/types';
import type { HolsterState } from '../../server/src/rpc/holster-schema';
import { callbackTimeout } from '../../shared/callbacks';
import {
  type EmoteId,
  type EmoteSelection,
  type EmoteState,
  getWorkspot,
} from '../../shared/emotes';
import {
  HOLO_MAP_SETTINGS_META,
  parseHoloMapSettings,
} from '../../shared/holo-map';
import type { UiConfig } from '../../shared/ui';
import { keyLabel } from '../../shared/ui-keys';
import {
  defaultVoiceRangeMeters,
  type MouthProfileName,
  type VoiceRangeMeters,
  voiceRangeProfile,
} from '../../shared/voice-range';
import { createAdminNoclip } from './admin-noclip';
import { createAdminTags } from './admin-tags';
import { createLocalAdminTools } from './admin-tools';
import { createClientApi } from './api';
import { createBodyReporter, readBodySex } from './body';
import { setClientGlobal } from './client-meta';
import { startClockPush } from './clock-push';
import { interruptsEmote, interruptsPlace } from './emote-interrupt';
import { createOutfitGesture, createOutfitArms } from './outfit';
import { createEmotePlayer } from './emotes';
import { createEntryScene } from './entry-scene';
import { buildHandlers } from './handlers';
import { createGps, createNativeMappinPort } from './holo-map/gps';
import { gamedataMappinVariant as PinVariant } from '@cybermp/client-types/enums';
import { completePins, variantStats, readNativePins } from './holo-map/pins';
import {
  createResourcePoints,
  nativePointPort,
} from './holo-map/resource-points';
import {
  createHoloScreen,
  holoMapDropped,
  watchHoloScreen,
} from './holo-map/screen';
import { createHoloSync, readPose } from './holo-map/sync';
import {
  readVehicleThirdPerson,
  requestVehicleFirstPerson,
} from './holo-map/vehicle-camera';
import { installHolster } from './holster';
import { installRemoteReveal } from './remote-reveal';
import { installRemoteHolster } from './holster-remote';
import { installInventory } from './inventory';
import { installHubKey } from './inventory/hub-key';
import { itemNames } from './inventory/names';
import { createScreenMode, installCrouchBlock } from './inventory/screen-mode';
import { createVView } from './inventory/v-view';
import { createJobsKeys } from './jobs-keys';
import { createLipsync, selfTargets } from './lipsync';
import { createDraftLoading, createLoadingScreens } from './loading';
import { installMoney } from './money';
import { mp } from './mp';
import { browser } from './rpc/browser';
import { buildClientRouter, r } from './rpc/router';
import { callWithRetry } from './rpc/retry';
import { server } from './rpc/server';
import { createScreens } from './screens';
import {
  installGenderChangeWatcher,
  nativeLoadingState,
  spawnAt,
  teleportTo,
  waitForArrival,
} from './spawn';
import { createStealthVisibility } from './stealth-visibility';
import { createThirdPersonControls } from './third-person';
import { createThirdPersonCamera } from './third-person-camera';
import { createLocaleStore, createStore, createTokenStore } from './token-store';
import { createNativeLanguage } from './native-language';
import { createHelp } from './ui/help';
import { createMenus } from './ui/menus';
import { createClientNotifier } from './ui/notifications';
import { createDoorPrompt } from './doors/prompt';
import { aimedDoor, apply, findDoor, readState } from './doors/game';
import { createDoorSync } from './doors/sync';
import type { DoorSyncMessage } from '../../server/src/doors/schema';
import { createVehicleLocks } from './vehicles';
import { createVoiceProbe } from './voice-probe';
import { createVoiceRange } from './voice-range';
import { createVoiceRangeDecal } from './voice-range-decal';
import { createVoiceRangeHalo } from './voice-range-halo';
import { createVoiceRangeOutline } from './voice-range-outline';

const PAGE_RESOURCE = 'cyberrp';

const log = (message: string, error?: unknown) => {
  if (error === undefined) console.log(message);
  else console.error(`${message}: ${describeError(error)}`);
};
/**
 * Sends a start-up request again when a load freeze made it time out (see
 * rpc/retry); `stale` says when its answer no longer matters.
 */
function retryRpc<T>(label: string, call: () => Promise<T>, stale?: () => boolean) {
  return callWithRetry(call, {
    stale,
    onRetry: (retry, delay, error) =>
      log(`CyberRP: ${label} retry ${retry} in ${delay} ms`, error),
  });
}

function formatPosition(p?: Vector3): string | undefined {
  if (!p || ![p.x, p.y, p.z].every(Number.isFinite) || (!p.x && !p.y && !p.z)) {
    return undefined;
  }
  return [p.x, p.y, p.z].map((v) => v.toFixed(3)).join(' ');
}

function sampleSpawnPosition(stage: string) {
  try {
    const state =
      mp.game.ScriptGameInstance.GetLoadingScreenSystem()?.GetLoadingScreenState();
    const loading =
      state != null && Number(String(state)) !== ELoadingScreenState.Hidden;
    const position = loading
      ? 'chargement en cours'
      : (formatPosition(mp.game.GetPlayer()?.GetWorldPosition()) ??
        'indisponible');
    log(`CyberRP: spawn probe ${stage} | ${position}`);
  } catch (error) {
    log(`CyberRP: spawn probe ${stage} | lecture indisponible`, error);
  }
}

const tokens = createTokenStore(mp.localStorage);
const locales = createLocaleStore(mp.localStorage);
/** Lot 11h-2: the game's on-screen language follows the player's; the player's own comes back when the resource stops. */
type OnScreenVar = { GetValue(): unknown; GetValues(): unknown[]; SetIndex(index: number): void };
const onScreen = (): OnScreenVar | undefined =>
  mp.game.ScriptGameInstance.GetSettingsSystem().GetVar('/language', 'OnScreen') as unknown as OnScreenVar | undefined;
const nativeLanguage = createNativeLanguage({
  game: {
    read() {
      try {
        const v = onScreen();
        return v ? { value: String(v.GetValue()), values: (v.GetValues() ?? []).map(String) } : undefined;
      } catch (error) {
        log('CyberRP: game language unreadable', error);
        return undefined;
      }
    },
    set(value) {
      try {
        const v = onScreen();
        const index = v ? (v.GetValues() ?? []).map(String).indexOf(value) : -1;
        if (!v || index < 0) return false;
        v.SetIndex(index);
        mp.game.ScriptGameInstance.GetSettingsSystem().ConfirmChanges();
        return String(v.GetValue()) === value;
      } catch (error) {
        log('CyberRP: game language change failed', error);
        return false;
      }
    },
  },
  saved: createStore(mp.localStorage, 'cyberrp.gameLanguage'),
  lastSet: createStore(mp.localStorage, 'cyberrp.gameLanguageSet'),
  log: (m) => log(`CyberRP: ${m}`),
});
mp.events.on('resourceStop', () => nativeLanguage.restore());
/** The locale the server last applied, if it is a language code. */
const savedLocale = (): Locale | undefined => {
  const locale = locales.load();
  return isLocaleCode(locale) ? locale : undefined;
};
const clientApi = createClientApi(log, (input) =>
  server.sdk.invoke.call(input, undefined, { timeout: callbackTimeout }),
);
let pageReady = false;
let unconscious = false;
let travelling = false;
// Lot 9: notifications, help prompts and menus drawn by the core page.
let uiConfig: UiConfig = { maxNotifications: 5, defaultSeconds: 5 };
const notifications = createClientNotifier({
  locale: () => savedLocale() ?? 'fr',
  defaultSeconds: () => uiConfig.defaultSeconds,
  push: (n) => {
    if (pageReady) browser.cyberrp.notification.trigger(n);
  },
  log,
});
const help = createHelp({
  // the key the player chose for the action (the registry is created below)
  keyOf: (id) => keys.keyOf(id),
  keyLabel,
  locale: () => savedLocale() ?? 'fr',
  push: (list) => {
    if (pageReady) browser.cyberrp.helps.trigger(list);
  },
});
clientApi.handle.on('playerDropped', help.clear);
mp.events.on('anyResourceStop', help.releaseOwner);
const menus = createMenus({
  show: (view) => screens.showUiMenu(view),
  hide: () => screens.closeUiMenu(),
  // the keybinds screen, the pause menu and every other window refuse a menu
  otherScreenOpen: () =>
    unconscious ||
    screens.state.route !== '/' ||
    gameMenus.size > 0 ||
    Object.keys(screens.state.view).some((key) => key !== 'uiMenu'),
  locale: () => savedLocale() ?? 'fr',
  reply: (token, result) => {
    void server.ui.menu.result
      .call({ token, result })
      .catch((error) => log('CyberRP: menu result failed', error));
  },
  log,
});
clientApi.handle.on('playerDropped', menus.closeAll);
mp.events.on('anyResourceStop', menus.releaseOwner);
let keyLoading = false;
const loading = createLoadingScreens((state) => {
  keyLoading = state !== null;
  if (pageReady) browser.cyberrp.setLoading.trigger(state);
});
const draftLoading = createDraftLoading(loading.start);
mp.events.onCef('cyberrp:draft-screen-ready', (step: string) =>
  draftLoading.ready(step),
);
mp.events.on(loadingEvents.begin, loading.begin);
mp.events.on(loadingEvents.update, loading.update);
mp.events.on(loadingEvents.end, loading.end);
mp.events.on('anyResourceStop', loading.clearOwner);

let nativeProgress: ReturnType<typeof setInterval> | undefined;
function stopNativeProgress() {
  if (nativeProgress !== undefined) clearInterval(nativeProgress);
  nativeProgress = undefined;
  loading.setFallback(null);
}

function refreshNativeProgress() {
  try {
    const { active, system } = nativeLoadingState(mp.game);
    if (!active) {
      stopNativeProgress();
      return;
    }
    const raw = system?.GetLoadingScreenProgress?.();
    const progress =
      typeof raw === 'number' && Number.isFinite(raw)
        ? Math.max(0, Math.min(100, Math.round(raw)))
        : undefined;
    loading.setFallback({
      title: 'loading.game',
      ...(progress === undefined ? {} : { progress }),
    });
  } catch {
    stopNativeProgress();
  }
}

installGenderChangeWatcher(mp.game, log);

mp.game.onInit(() => {
  mp.game.observeAfter(
    'LoadingScreenSystem',
    'OnLoadingScreenStateChange',
    (_self, state) => {
      if (Number(String(state)) === ELoadingScreenState.Hidden)
        stopNativeProgress();
      else nativeProgress ??= setInterval(refreshNativeProgress, 250);
    },
  );
});

let arrivalTicket: LoadingTicket | undefined;
let arrivalGeneration = 0;
let travelGeneration = 0;
function moveTo(position: Vector3, yaw: number | undefined, current: () => boolean, rescue: boolean) {
  return travel({
    now: Date.now, current, log,
    wait: () => new Promise(resolve => setTimeout(resolve, 100)),
    position: () => mp.game.GetPlayer()?.GetWorldPosition(),
    blocked: () => unconscious || !!mp.game.GetMountedVehicle(mp.game.GetPlayerObject()),
    move: () => teleportTo(mp, position, yaw),
    loading: () => nativeLoadingState(mp.game).active,
  }, position, rescue);
}
clientApi.handle.on('playerDropped', () => {
  arrivalGeneration++;
  travelGeneration++;
  arrivalTicket?.end();
  arrivalTicket = undefined;
});

const adminTags = createAdminTags(
  () =>
    server.adminTools.tagPositions.call(undefined, undefined, {
      timeout: 6500,
    }),
  (tags) => browser.cyberrp.setPlayerTags.trigger(tags),
  log,
);
clientApi.handle.on('playerDropped', adminTags.stop);
const adminTools = createLocalAdminTools(
  clientApi.handle.getPlayer,
  log,
  (enabled) => screens.setAdminGodmode(enabled),
);
clientApi.handle.on('playerLoaded', adminTools.rememberHealth);
clientApi.handle.on('playerDropped', adminTools.clear);
const stealthVisibility = createStealthVisibility(mp, log);
let currentRescue: number | undefined;
const adminNoclip = createAdminNoclip(mp, log, () => {
  void server.admin.stopFlight
    .call()
    .catch((error) =>
      log('CyberRP: arrêt serveur du noclip impossible', error),
    );
});
clientApi.handle.on('playerDropped', adminNoclip.stop);
clientApi.handle.on('playerDropped', () => stealthVisibility.setHidden([]));
const scene = createEntryScene(mp, log, () =>
  parseHoloMapSettings(mp.meta.getGlobalMeta(HOLO_MAP_SETTINGS_META)),
);
const screens = createScreens(
  mp,
  {
    navigate: (path) => browser.cyberrp.navigate.trigger(path),
    setView: (view) => browser.cyberrp.setView.trigger(view),
    setAdminFlight: (flight) => browser.cyberrp.setAdminFlight.trigger(flight),
    setAdminGodmode: (enabled) =>
      browser.cyberrp.setAdminGodmode.trigger(enabled),
    setLocale: (state) => browser.cyberrp.setLocale.trigger(state),
    creationError: (e) => browser.cyberrp.creationError.trigger(e),
    draftRestored: () => browser.cyberrp.draftRestored.trigger(),
  },
  log,
);
let keysConfig: KeyConfig = { defaults: {}, maxQuickEmotes: 10 };
let keyTextFocus = false;
let keyCapturing = false;
const gameMenus = new Set<string>();
const keys = createKeyRegistry({
  prefs: createKeyStorage(mp.localStorage),
  configDefaults: () => keysConfig.defaults,
  maxQuickEmotes: () => keysConfig.maxQuickEmotes,
  log,
});
const keyGuard = createGuard({
  down: () => unconscious,
  characterLoaded: () => !!clientApi.handle.getPlayer()?.characterId,
  loading: () => keyLoading,
  route: () => screens.state.route,
  view: () => screens.state.view,
  gameMenuOpen: () => gameMenus.size > 0,
  capturing: () => keyCapturing,
  textFocus: () => keyTextFocus,
});
const keysFree = () =>
  keyGuard.allowed({
    id: '',
    label: '',
    category: 'general',
    owner: 'cyberrp',
    key: null,
    defaultKey: null,
  });
mp.events.onCef('cyberrp:text-focus', (focused: boolean) => {
  keyTextFocus = focused === true;
});
mp.game.onceGameLoaded(() => {
  for (const name of [
    'MenuScenario_PauseMenu',
    'MenuScenario_HubMenu',
  ] as const) {
    mp.game.observe(name, 'OnEnterScenario', () => {
      gameMenus.add(name);
      log(`CyberRP: [keys] entered ${name}`);
    });
    mp.game.observe(name, 'OnLeaveScenario', () => {
      gameMenus.delete(name);
      log(`CyberRP: [keys] left ${name}`);
    });
  }
});
clientApi.handle.on('playerDropped', () => {
  keys.releaseAll();
  keys.releaseOwner('server');
  keyTextFocus = false;
  keyCapturing = false;
  coreKeys.adminAllowed(false);
  screens.closeShowcase();
});
mp.events.on('anyResourceStop', (owner: string) => keys.releaseOwner(owner));
// a help prompt tied to an action follows the key the player chose
keys.onChange(() => help.refresh());
// Lot 9: other client resources reach them through the SDK (`ui`, `keys`).
clientApi.provideUi({
  notifier: notifications,
  help,
  menus,
  keys: {
    register: (owner, def) => keys.register(owner, def),
    keyOf: (id) => keys.keyOf(id),
    releaseOwner: (owner) => keys.releaseOwner(owner),
  },
});
mp.events.on('resourceStop', () => keys.releaseAll());
const emotePlayer = createEmotePlayer(mp, log, () => {
  meals.stop(mp.network.getLocalPlayerId());
  return thirdPersonCamera.stopIdle();
}, mealProps, { enabled: consumablesEnabled, interaction: consumeEvent });
const thirdPersonCamera = createThirdPersonCamera(
  mp,
  log,
  emotePlayer.isPlaying,
);
const thirdPerson = createThirdPersonControls(
  mp,
  thirdPersonCamera,
  keysFree,
  log,
);
let thirdPersonPermissionRevision = 0;
let thirdPersonAllowed = false;
function applyThirdPersonPermission(allowed: boolean, reason?: string) {
  thirdPersonPermissionRevision++;
  thirdPersonAllowed = allowed;
  void vView
    .permissionChanged(allowed)
    ?.catch((error) => log('CyberRP: [inventory] V view close failed', error));
  thirdPerson.setAllowed(allowed, reason);
}
function refreshThirdPersonPermission() {
  const revision = thirdPersonPermissionRevision;
  void retryRpc(
    'TPP permission',
    () => server.thirdPerson.get.call(),
    () => revision !== thirdPersonPermissionRevision,
  )
    .then((allowed) => {
      if (revision === thirdPersonPermissionRevision)
        applyThirdPersonPermission(allowed);
    })
    .catch((error) => {
      if (revision === thirdPersonPermissionRevision)
        applyThirdPersonPermission(false);
      log('CyberRP: TPP permission request failed', error);
    });
}
let activeEmote: EmoteId | null = null;
let activeEmoteLoop = false;
let emotePending = false;
let emoteTimer: ReturnType<typeof setInterval> | undefined;
let emoteRevision = 0;
let emoteSession = 0;

function clearEmoteTimer() {
  if (emoteTimer !== undefined) clearInterval(emoteTimer);
  emoteTimer = undefined;
}

function updateRemoteEmote(state: EmoteState) {
  emoteRevision++;
  if (state.emote) meals.stop(state.playerId);
  emotePlayer.update(state);
}

const eyeGlow = installEyeGlow(mp, log);
clientApi.provideEyeGlow({
  send: request => {
    void server.eyeGlow.set.call(request).catch(error => log('CyberRP: eye glow request failed', error));
  },
  isOn: eyeGlow.localOn,
});
mp.events.on('resourceStop', clientApi.releaseEyeGlow);
function applyEyeGlow(state: EyeGlowState) {
  eyeGlow.update(state);
  clientApi.eyeGlow(eyeGlow.localOn());
}
let eyeGlowSession = 0;
const eyeGlowRevisions = new Map<number, number>();
function updateEyeGlow(state: EyeGlowState) {
  eyeGlowRevisions.set(
    state.playerId,
    (eyeGlowRevisions.get(state.playerId) ?? 0) + 1,
  );
  if (clientApi.handle.getPlayer()?.characterId) applyEyeGlow(state);
}
function refreshEyeGlows(targetId?: number) {
  const character = clientApi.handle.getPlayer()?.characterId;
  if (!character) return;
  const session = eyeGlowSession;
  const revisions = new Map(eyeGlowRevisions);
  void retryRpc(
    'eye glow list',
    () => server.eyeGlow.list.call(),
    () =>
      session !== eyeGlowSession ||
      clientApi.handle.getPlayer()?.characterId !== character,
  )
    .then((states) => {
      if (
        session !== eyeGlowSession ||
        clientApi.handle.getPlayer()?.characterId !== character
      )
        return;
      for (const state of states) {
        if (
          (targetId === undefined || state.playerId === targetId) &&
          eyeGlowRevisions.get(state.playerId) === revisions.get(state.playerId)
        )
          applyEyeGlow(state);
      }
      if (
        targetId !== undefined &&
        !states.some((s) => s.playerId === targetId) &&
        eyeGlowRevisions.get(targetId) === revisions.get(targetId)
      )
        applyEyeGlow({ playerId: targetId, self: targetId === mp.network.getLocalPlayerId(), color: null, intensity: 0.1 });
    })
    .catch((error) => log('CyberRP: eye glow list failed', error));
}
function resetEyeGlows() {
  eyeGlowSession++;
  eyeGlowRevisions.clear();
  eyeGlow.reset();
  clientApi.eyeGlow(false);
}
clientApi.handle.on('playerDropped', resetEyeGlows);
clientApi.handle.on('playerLoaded', () => {
  resetEyeGlows();
  refreshEyeGlows();
});
mp.events.on('remotePlayerStreamIn', (id) => refreshEyeGlows(id));

mp.events.on('resourceStop', resetEyeGlows);

installRemoteReveal(mp, log);
const remoteHolster = installRemoteHolster(mp, log);
let holsterSession = 0;
const holsterRevisions = new Map<number, number>();
function updateRemoteHolster(state: HolsterState) {
  holsterRevisions.set(
    state.playerId,
    (holsterRevisions.get(state.playerId) ?? 0) + 1,
  );
  if (clientApi.handle.getPlayer()?.characterId) remoteHolster.update(state);
}
function refreshHolsters(targetId?: number) {
  const character = clientApi.handle.getPlayer()?.characterId;
  if (!character) return;
  const session = holsterSession;
  const revisions = new Map(holsterRevisions);
  void retryRpc(
    'HOLSTER remote list',
    () => server.holster.list.call(),
    () =>
      session !== holsterSession ||
      clientApi.handle.getPlayer()?.characterId !== character,
  )
    .then((states) => {
      if (
        session !== holsterSession ||
        clientApi.handle.getPlayer()?.characterId !== character
      )
        return;
      for (const state of states) {
        if (
          (targetId === undefined || state.playerId === targetId) &&
          holsterRevisions.get(state.playerId) === revisions.get(state.playerId)
        )
          remoteHolster.update(state);
      }
      if (
        targetId !== undefined &&
        !states.some((s) => s.playerId === targetId) &&
        holsterRevisions.get(targetId) === revisions.get(targetId)
      )
        remoteHolster.update({ playerId: targetId, report: null });
    })
    .catch((error) => log('HOLSTER remote list failed', error));
}
function resetRemoteHolsters() {
  holsterSession++;
  holsterRevisions.clear();
  remoteHolster.reset();
}
clientApi.handle.on('playerDropped', resetRemoteHolsters);
clientApi.handle.on('playerLoaded', () => {
  resetRemoteHolsters();
  localHolster.resend();
  refreshHolsters();
});
mp.events.on('remotePlayerStreamIn', (id) => refreshHolsters(id));

function refreshEmotes(targetId?: number) {
  const character = clientApi.handle.getPlayer()?.characterId;
  if (!character) return;
  const revision = emoteRevision;
  void retryRpc(
    'active emotes',
    () => server.emotes.list.call(),
    () =>
      clientApi.handle.getPlayer()?.characterId !== character ||
      emoteRevision !== revision,
  )
    .then((states) => {
      if (
        clientApi.handle.getPlayer()?.characterId !== character ||
        emoteRevision !== revision
      )
        return;
      for (const state of states) {
        if (targetId === undefined || state.playerId === targetId)
          emotePlayer.update(state);
      }
    })
    .catch((error) => log('CyberRP: could not load active emotes', error));
}

clientApi.handle.on('playerLoaded', () => {
  refreshEmotes();
  refreshThirdPersonPermission();
});
clientApi.handle.on('playerDropped', () => {
  emoteSession++;
  activeEmote = null;
  clearEmoteTimer();
  applyThirdPersonPermission(false, 'character exit');
  emotePlayer.clear();
  screens.closeEmotes();
});
mp.events.on('remotePlayerStreamIn', (id) => refreshEmotes(id));
mp.events.on('resourceStop', () => {
  emoteSession++;
  thirdPersonPermissionRevision++;
  clearEmoteTimer();
  try {
    setClientGlobal(mp.meta, 'cyberrp:invView', false);
  } catch {
    /* best effort, the start-up reset is the one that counts */
  }
});
const probeVoice = createVoiceProbe(mp, log);
mp.commands.add('rpvoiceprobe', (_id, args) => probeVoice(args));

// The RP inventory owns the game's: emptied and mirrored once the character stands in the world.
const inventory = installInventory(mp, log, {
  // The TS Report type is wider than the schema only for `equip.slot`, which this client never sends.
  report: (report) =>
    server.inventory.report.call(
      report as Parameters<typeof server.inventory.report.call>[0],
    ),
  notice: (reason) => {
    if (pageReady) browser.cyberrp.setLoadingError.trigger(reason);
  },
  quickItems: (items) => {
    if (pageReady) browser.cyberrp.setQuickItems.trigger(items);
  },
}, item => { void meals.animate(item); });
clientApi.handle.on('playerDropped', () => { dropInteractionProps(); inventory.dropped(); });
// Marmur Bank: the server's machine screens drawn natively on the drop points, clicks sent back.
const money = installMoney(mp, log, {
  press: (input) => server.money.press.call(input),
  closeView: (on) => {
    if (on)
      help.show('cyberrp', 'cyberrp:closeView', {
        key: 'IK_C',
        text: coreUiText('client.leave'),
      });
    else help.hide('cyberrp', 'cyberrp:closeView');
  },
  locale: () => savedLocale() ?? 'fr',
});
let holsterFamilies: Record<string, HolsterFamily> = {};
let holsterReportRevision = 0;
const localHolster = installHolster(
  mp,
  log,
  () => !!clientApi.handle.getPlayer()?.characterId,
  (map) => {
    holsterFamilies = map;
    if (pageReady) browser.cyberrp.setHolsterFamilies.trigger(map);
  },
  (report) => {
    const character = clientApi.handle.getPlayer()?.characterId;
    if (character) {
      const revision = ++holsterReportRevision;
      void retryRpc(
        'HOLSTER report',
        () => server.holster.set.call(report),
        () =>
          revision !== holsterReportRevision ||
          clientApi.handle.getPlayer()?.characterId !== character,
      )
        .then((accepted) => {
          if (!accepted) log('HOLSTER report rejected');
        })
        .catch((error) => log('HOLSTER report failed', error));
    }
  },
);

const interactionProps = createProps({ mp, inventory: inventory.props, log });
function dropInteractionProps() {
  try { interactionProps.drop(); } catch (error) { log('CyberRP: held prop cleanup failed', error); }
}
const placePlayback = createWorkspotPlayback(mp, log);
const placePrompt = createPlacePrompt({
  show: text => help.show('cyberrp', 'cyberrp:place', { action: 'cyberrp:emotes.stop', text }),
  hide: () => help.hide('cyberrp', 'cyberrp:place'),
  now: Date.now,
});
const placeRay: Ray = (from, to) => {
  const vector = (point: typeof from) => Object.assign(new mp.game.Vector4(), { ...point, w: 1 });
  for (const group of ['Static', 'PlayerBlocker']) {
    const [hit, result] = mp.game.ScriptGameInstance.GetSpatialQueriesSystem()
      .SyncRaycastByCollisionGroup(vector(from), vector(to), group, false, false);
    if (hit && result) return { hit: true, point: result.position, normal: result.normal };
  }
  return { hit: false };
};
function placeActor(id: number): gameObject | undefined {
  if (id === mp.network.getLocalPlayerId()) return mp.game.GetPlayerObject();
  const hash = mp.network.getPlayerGameId(id);
  if (!hash || hash === -1) return undefined;
  return mp.game.ScriptGameInstance.FindEntityByID(Object.assign(new mp.game.entEntityID(), { hash })) as gameObject | undefined;
}
setClientGlobal(mp.meta, 'cyberrp:interactionTpp', false);
function upperDuration(actor: gameObject, name: string) {
  const controller = (actor as unknown as {
    GetAnimationControllerComponent(): { GetAnimationDuration(clip: string): number } | undefined;
  }).GetAnimationControllerComponent();
  return controller?.GetAnimationDuration(name) ?? -1;
}
const upper = createUpperBody<gameObject>({
  wrapper: (actor, weight) => mp.game.entAnimationControllerComponent.SetAnimWrapperWeight(actor, 'sickLocomotion', weight),
  duration: (actor, name) => {
    const controller = (actor as unknown as {
      GetAnimationControllerComponent(): { GetAnimationDuration(clip: string): number } | undefined;
    }).GetAnimationControllerComponent();
    return controller?.GetAnimationDuration(name) ?? -1;
  },
  feature: (actor, weight, source, layer) => {
    const feature = new mp.game.AnimFeature_Bump();
    feature.direction = weight;
    feature.source = source;
    feature.intensity = 0;
    mp.game.entAnimationControllerComponent.ApplyFeature(actor, layer, feature);
  },
  log,
});
const outfitArms = createOutfitArms<gameObject>({
  upper, actor: placeActor, localId: () => mp.network.getLocalPlayerId(),
  relay: () => server.upperBody.play.call('outfit'), log,
});
function mealProps(id: number, actor: gameObject): ReturnType<typeof createProps> {
  return id === mp.network.getLocalPlayerId() ? interactionProps :
    createProps({ mp, inventory: inventory.props, log, remote: actor });
}
function interactionOptions() { return interactionSettings(mp.meta.getGlobalMeta(INTERACTION_SETTINGS_META)); }
function consumablesEnabled() { return interactionOptions().consumables; }
function consumeEvent(started: boolean) { clientApi.interaction('consume', started); }
const meals = createMeals<gameObject>({
  enabled: consumablesEnabled, interaction: consumeEvent,
  upper, log, localId: () => mp.network.getLocalPlayerId(), actor: placeActor, props: mealProps,
  relay: kind => server.upperBody.play.call(kind),
  blocked: (id, actor): boolean => {
    const local = id === mp.network.getLocalPlayerId();
    return mealBlocked({
      dead: actor.IsDead(), vehicle: !!mp.game.GetMountedVehicle(actor),
      emote: emotePlayer.isPlaying(id) || (local && (activeEmote !== null || emotePending)),
      smoking: local ? walkSmoking.busy() || seatedSmoking.busy() || smoking.smoking() : places.smokingArm(id),
    });
  },
});
const placeProbe = createEntryProbe<gameObject>({
  duration: (actor, name) => upperDuration(actor, name),
  inWorkspot: actor => mp.game.ScriptGameInstance.GetWorkspotSystem().IsActorInWorkspot(actor),
  later: (ms, run) => { setTimeout(run, ms); },
  log: message => log(message),
});
const places = createPlaces({
  enabled: () => interactionOptions().places,
  interaction: clientApi.interaction,
  walking: actor => createWalkSmoking({
    actor: () => actor, upper, random: Math.random, log,
    props: createProps({ mp, inventory: inventory.props, log, remote: actor }),
    meta: () => {}, blocked: () => false,
  }),
  playback: {
    ...placePlayback,
    start: (playerId, actor, entry, ...rest) => {
      if (playerId === mp.network.getLocalPlayerId()) placeProbe(actor, entry.workspot);
      return placePlayback.start(playerId, actor, entry, ...rest);
    },
  },
  localId: () => mp.network.getLocalPlayerId(), actor: placeActor,
  free: () => {
    if (!clientApi.handle.getPlayer()?.characterId || arrivalTicket || !keysFree() || emotePending ||
      activeEmote !== null || emotePlayer.isPlaying()) return false;
    const actor = mp.game.GetPlayerObject();
    return !!actor && !actor.IsDead() && !mp.game.GetMountedVehicle(actor) &&
      !mp.game.ScriptGameInstance.GetWorkspotSystem().IsActorInWorkspot(actor);
  },
  unsafe: () => {
    const actor = mp.game.GetPlayerObject();
    return !actor || actor.IsDead() || !!mp.game.GetMountedVehicle(actor);
  },
  probe: () => {
    const actor = mp.game.GetPlayerObject();
    return actor ? findPlace(placeRay, actor.GetWorldPosition(), actor.GetWorldYaw(), interactionOptions().reach) : null;
  },
  prompt: placePrompt,
  emotePlaying: () => activeEmote !== null || emotePending || emotePlayer.isPlaying(),
  stopEmote: () => {
    emoteSession++;
    clearEmoteTimer();
    activeEmote = null;
    void emotePlayer.select(null);
    void server.emotes.set.call(null).catch(error => log('CyberRP: could not clear the emote', error));
  },
  set: place => server.interactions.set.call(place),
  meta: active => {
    setClientGlobal(mp.meta, 'cyberrp:interactionTpp', active);
    if (!active) { smoking.clear(); seatedSmoking.clear(); dropInteractionProps(); }
  }, log,
});
function smokeBlocked(walking = false) {
  const actor = mp.game.GetPlayerObject();
  return !actor || walkSmokeBlocked({
    enabled: interactionOptions().cigarette,
    dead: actor.IsDead(), combat: (actor as unknown as PlayerPuppet).IsInCombat(),
    vehicle: !!mp.game.GetMountedVehicle(actor), place: walking && !!places.seated(),
    emote: activeEmote !== null || emotePending || emotePlayer.isPlaying(),
  });
}
let upperActor: gameObject | undefined;
const walkSmoking = createWalkSmoking({
  actor: () => (upperActor = mp.game.GetPlayerObject() ?? undefined),
  upper, props: interactionProps, random: Math.random, log,
  blocked: () => smokeBlocked(true),
  interaction: started => clientApi.interaction('smoke', started),
  meta: () => setClientGlobal(mp.meta, 'cyberrp:interactionTpp', !!places.seated()),
  ended: () => {
    if (!places.seated()) void server.interactions.set.call(null).catch(error => log('CyberRP: smoke stop failed', error));
  },
});
// Seated: the place's sit loop goes on and only the right arm smokes (no jump into the Sit And Smoke loop,
// whose idle/puff joins made V twitch).
const seatedSmoking = createWalkSmoking({
  actor: () => (upperActor = mp.game.GetPlayerObject() ?? undefined),
  upper, props: interactionProps, random: Math.random, log,
  blocked: () => smokeBlocked() || !places.seated(),
  interaction: started => clientApi.interaction('smoke', started),
  meta: () => setClientGlobal(mp.meta, 'cyberrp:interactionTpp', !!places.seated()),
  ended: () => { void server.interactions.smokeStop.call().catch(error => log('CyberRP: smoke stop failed', error)); },
});
function resetUpperBody() {
  outfitArms.clear();
  meals.clear();
  walkSmoking.clear();
  seatedSmoking.clear();
  if (upperActor) upper.reset(upperActor);
  upperActor = undefined;
}
const smoking = createSmoking({
  seated: places.seated, ready: places.ready, blocked: smokeBlocked,
  props: interactionProps,
  jump: tag => placePlayback.jump(mp.network.getLocalPlayerId(), tag, true),
  leave: () => { places.quickAction('exit'); },
});
function quickInteractionAction() {
  if (walkSmoking.smoking()) { walkSmoking.stop(); return true; }
  if (seatedSmoking.smoking()) { seatedSmoking.stop(); return true; }
  if (smoking.smoking()) { smoking.stop(); return true; }
  return places.quickAction();
}
let interactionRevision = 0;
function updateInteraction(state: InteractionState) {
  interactionRevision++;
  if (state.smoking) meals.stop(state.playerId);
  if (clientApi.handle.getPlayer()?.characterId) places.update(state);
}
function refreshInteractions(targetId?: number) {
  const character = clientApi.handle.getPlayer()?.characterId;
  if (!character) return;
  const revision = interactionRevision;
  void retryRpc(
    'active interactions',
    () => server.interactions.list.call(),
    () => character !== clientApi.handle.getPlayer()?.characterId || revision !== interactionRevision,
  ).then(states => {
    if (character !== clientApi.handle.getPlayer()?.characterId || revision !== interactionRevision) return;
    for (const state of states) if (targetId === undefined || state.playerId === targetId) places.update(state);
  }).catch(error => log('CyberRP: could not load active interactions', error));
}
clientApi.handle.on('playerLoaded', () => refreshInteractions());
clientApi.handle.on('playerDropped', () => { interactionRevision++; resetUpperBody(); places.clear(); });
mp.events.on('remotePlayerStreamIn', id => refreshInteractions(id));
mp.events.on('remotePlayerStreamOut', playerId => {
  interactionRevision++;
  outfitArms.streamOut(playerId);
  meals.streamOut(playerId);
  places.streamOut(playerId);
});
mp.events.on('resourceStop', () => { resetUpperBody(); places.dispose(); dropInteractionProps(); });
mp.game.onInputKeyEvent((action, key) => {
  if (places.seated() && keysFree() && interruptsPlace(action, key)) quickInteractionAction();
});

// The RP inventory screen. In an RP session the game's hub key (I, the gamepad
// inventory button) opens it and the other hub menus stay shut; /inventaire too.
const inGameplay = () =>
  !unconscious &&
  !!clientApi.handle.getPlayer()?.characterId &&
  !arrivalTicket &&
  screens.state.route === '/' &&
  screens.state.view.adminMenu !== true &&
  screens.state.view.emoteMenu !== true;
// A restarted client must not inherit a V view the previous instance left on (meta outlives the JS realm).
setClientGlobal(mp.meta, 'cyberrp:invView', false);
// The V view: the weapon is holstered, the camera goes third person (ITP) and V is seen from outside.
const vView = createVView({
  activeWeapon: () => {
    const player = mp.game.GetPlayerObject();
    const weapon = player
      ? mp.game.ScriptedPuppet.GetActiveWeapon(player)
      : undefined;
    return weapon ? { item: weapon.GetItemID() } : undefined;
  },
  holster: () => {
    const player = mp.game.GetPlayerObject();
    const request = new mp.game.EquipmentSystemWeaponManipulationRequest();
    request.owner = player as never;
    request.requestType = EquipmentManipulationAction.UnequipWeapon;
    mp.game.ScriptGameInstance.GetScriptableSystemsContainer()
      .Get('EquipmentSystem')
      .QueueRequest(request);
  },
  draw: (item) => {
    const request = new mp.game.gameDrawItemRequest();
    request.owner = mp.game.GetPlayerObject() as never;
    request.itemID = item as never;
    mp.game.ScriptGameInstance.GetScriptableSystemsContainer()
      .Get('EquipmentSystem')
      .QueueRequest(request);
  },
  stillEquipped: (item) =>
    mp.game.ScriptGameInstance.GetTransactionSystem().HasItem(
      mp.game.GetPlayerObject(),
      item as never,
    ),
  setMeta: (on) => setClientGlobal(mp.meta, 'cyberrp:invView', on),
  thirdPersonAllowed: () => thirdPersonAllowed,
  inScreenMode: () =>
    screens.state.view.inventoryMenu === true && screenMode.mode() === 'screen',
  itpReady: () => mp.meta.getGlobalMeta<boolean>('cyberrp:itpReady') === true,
  wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});
// One close for every path (button, page keys, game keys, screen mode): the weapon comes back first.
let closing = false;
function closeInventory() {
  if (closing) return;
  closing = true;
  try {
    if (vView.isOn())
      void vView
        .set(false)
        .catch((error) =>
          log('CyberRP: [inventory] V view close failed', error),
        );
    screenMode.closed();
    screens.closeInventory();
  } finally {
    closing = false;
  }
}
const screenMode = createScreenMode({
  now: Date.now,
  setInput: (mode) => {
    screens.setInventoryInput(mode);
    void vView
      .modeChanged(mode)
      ?.catch((error) =>
        log('CyberRP: [inventory] V view mode change failed', error),
      );
  },
  close: closeInventory,
});
// One override for both screens: CTRL must not crouch V while either hands the input to the game.
installCrouchBlock(
  mp,
  () => screenMode.blocksCrouch() || holoScreen.blocksCrouch() || clientApi.blocksCrouch(),
  log,
);
const openInventory = () => {
  if (
    !screenMode.canOpen() ||
    !inGameplay() ||
    screens.state.view.inventoryMenu === true
  )
    return;
  holoScreen.close();
  screenMode.opened();
  screens.showInventory();
};
installHubKey(
  mp,
  {
    active: () => !!clientApi.handle.getPlayer()?.characterId,
    canOpen: screenMode.canOpen,
    swallowsPause: () =>
      screenMode.swallowsPause() || holoScreen.swallowsPause(),
    open: openInventory,
    canOpenMap: () => holoScreen.canOpen(),
    openMap: () => {
      holoScreen.open();
    },
  },
  log,
);
mp.commands.add('inventaire', () => openInventory());
mp.commands.add('inventory', () => openInventory());
clientApi.handle.on('playerDropped', closeInventory);
mp.game.onInputKeyEvent((action, key) => {
  if (screens.state.view.inventoryMenu !== true) return;
  const name = EInputKey[key];
  if (
    action === EInputAction.IACT_Press &&
    (name === 'IK_LControl' || name === 'IK_RControl')
  )
    screenMode.ctrl('game');
  else if (action === EInputAction.IACT_Press) {
    if (name === 'IK_Escape') screenMode.key('escape');
    else if (name === 'IK_I') screenMode.key('i');
    else if (name === 'IK_Tab') screenMode.key('tab');
  }
});
const inventoryScreen = {
  close: closeInventory,
  names: (items: string[]) => {
    log('CyberRP: inventory details items=' + items.length);
    return itemNames(mp, items);
  },
  ctrl: () => screenMode.ctrl('page'),
  vview: async (on: boolean) => {
    await vView
      .set(on)
      .catch((error) => log('CyberRP: [inventory] V view failed', error));
    return vView.isOn();
  },
  vviewAllowed: () => vView.allowed(),
};

// The holo map (lot 10): the game's map key (M) opens it, the page draws it. A first person screen:
// it closes the inventory, and third person (ITP or the vehicle camera) closes it.
// A restarted client must not inherit a map flag the previous instance left on (meta outlives the JS realm).
setClientGlobal(mp.meta, 'cyberrp:holoMap', false);
// Same lock for the screens of other resources (SDK `firstPerson`, the Holophone).
const setFirstPerson = (on: boolean) => setClientGlobal(mp.meta, 'cyberrp:firstPerson', on);
setFirstPerson(false);
clientApi.provideFirstPerson(setFirstPerson);
mp.events.on('resourceStop', () => setFirstPerson(false));
const every = (ms: number, fn: () => void) => {
  const timer = setInterval(fn, ms);
  return () => clearInterval(timer);
};
const nativeMappins = createNativeMappinPort(mp);
const holoGps = createGps(
  nativeMappins,
  { now: Date.now, every },
  (destination) => {
    if (pageReady) browser.holoMap.destination.trigger(destination);
  },
);
mp.commands.add('rpmapins', () => {
  void server.admin.menuState.call().then(state => {
    if (!state) return;
    const stats = variantStats(mp.game.ScriptGameInstance.GetMappinSystem().GetAllMappins() ?? []);
    log('CyberRP: map variants=' + stats.length);
    for (const {variant,total,active} of stats)
      log('CyberRP: map variant=' + variant + ' ' + (PinVariant[variant] ?? '?') + ' total=' + total + ' active=' + active);
  }).catch(error => log('CyberRP: map variants failed',error));
});
const holoSync = createHoloSync({
  pose: () => readPose(mp),
  pins: (excludeId) =>
    completePins(readNativePins(mp, excludeId, resourcePoints.labelOf, resourcePoints.kindOf),
      parseHoloMapSettings(mp.meta.getGlobalMeta(HOLO_MAP_SETTINGS_META)).hiddenKinds ?? []),
  gps: holoGps,
  send: {
    pose: (pose) => {
      if (pageReady) browser.holoMap.pose.trigger(pose);
    },
    pins: (pins) => {
      if (pageReady) browser.holoMap.pins.trigger(pins);
    },
    destination: (destination) => {
      if (pageReady) browser.holoMap.destination.trigger(destination);
    },
  },
  every,
});
const itpActive = () =>
  mp.meta.getGlobalMeta<boolean>('cyberrp:itpEnabled') === true;
// The map's view replaced by another screen, or third person entered: the map closes.
let stopHoloWatch: (() => void) | undefined;
function startHoloWatch() {
  stopHoloWatch?.();
  stopHoloWatch = watchHoloScreen(
    {
      close: holoScreen.close,
      onItpChanged: (active) => {
        if (holoScreen.isOpen() && active)
          log(`CyberRP: [holo-map] closing: itp active=${active}`);
        holoScreen.onItpChanged(active);
      },
      onVehicleCameraChanged: holoScreen.onVehicleCameraChanged,
    },
    {
      mapShown: () => screens.state.view.holoMap === true,
      itpActive,
      vehicleThirdPerson: () => readVehicleThirdPerson(mp, log),
      every,
      log,
    },
  );
}
const holoScreen = createHoloScreen({
  inGameplay,
  inventoryOpen: () => screens.state.view.inventoryMenu === true,
  closeInventory,
  itpActive,
  vehicleThirdPerson: () => readVehicleThirdPerson(mp, log),
  vehicleToFirstPerson: () => requestVehicleFirstPerson(mp, log),
  settings: () =>
    parseHoloMapSettings(mp.meta.getGlobalMeta(HOLO_MAP_SETTINGS_META)),
  show: () => {
    screens.showHoloMap();
    if (pageReady) browser.holoMap.inputMode.trigger('screen');
    startHoloWatch();
  },
  hide: () => {
    stopHoloWatch?.();
    stopHoloWatch = undefined;
    screens.closeHoloMap();
  },
  setInput: (mode) => {
    screens.setHoloMapInput(mode);
    if (pageReady) browser.holoMap.inputMode.trigger(mode);
  },
  setOpenFlag: (open) => {
    log(`CyberRP: [holo-map] open=${open}`);
    setClientGlobal(mp.meta, 'cyberrp:holoMap', open);
    clientApi.holoMap(open);
    clientApi.handle.eyeGlow?.set(EYE_GLOW_MAP_OWNER, open);
  },
  sync: holoSync,
  now: Date.now,
});
clientApi.handle.on('playerDropped', () => holoMapDropped(holoScreen, holoGps));
mp.events.on('resourceStop', () => {
  stopHoloWatch?.();
  holoSync.stop();
  holoGps.dispose();
  try {
    setClientGlobal(mp.meta, 'cyberrp:holoMap', false);
  } catch {
    /* best effort, the start-up reset is the one that counts */
  }
});
mp.game.onInputKeyEvent((action, key) => {
  if (!holoScreen.isOpen() || action !== EInputAction.IACT_Press) return;
  const name = EInputKey[key];
  if (name === 'IK_LControl' || name === 'IK_RControl') holoScreen.ctrl('game');
  else if (name === 'IK_Escape' || name === 'IK_M') {
    if (holoScreen.key(name === 'IK_M' ? 'm' : 'escape'))
      log(`CyberRP: [holo-map] closed by the game key ${name}`);
  }
});
// Points server resources declare (ATMs, counters...): native pins, so the minimap, the map and the holo map show them.
const resourcePoints = createResourcePoints(
  nativePointPort(nativeMappins),
  log,
);
clientApi.handle.on('playerDropped', resourcePoints.clear);
mp.events.on('resourceStop', resourcePoints.clear);
const holoMapScreen = {
  close: () => {
    if (holoScreen.isOpen()) log('CyberRP: [holo-map] closed by the page');
    holoScreen.close();
  },
  ctrl: () => holoScreen.ctrl('page'),
  setDestination: (point: { x: number; y: number; z: number }) =>
    holoGps.set(point),
  clearDestination: () => {
    holoGps.clearMine();
  },
};

// Mouth animation. Driven later by proximity chat's voice detection, never by
// the push-to-talk key; until then only the preview command below moves it.
const lipsync = createLipsync(mp, log);
mp.events.on('resourceStop', () => lipsync.stopAll());
clientApi.handle.on('playerDropped', () => lipsync.stopAll());
const voiceRange = createVoiceRange({
  storage: mp.localStorage,
  canCycle: keysFree,
  show: (range) => {
    if (pageReady) browser.cyberrp.setVoiceRange.trigger(range);
  },
  log,
});
let meters: VoiceRangeMeters = defaultVoiceRangeMeters;
let metersGeneration = 0;
const halo = createVoiceRangeHalo(
  mp,
  log,
  createVoiceRangeOutline(mp, log),
  createVoiceRangeDecal(mp, log),
);
clientApi.handle.on('playerLoaded', () => {
  voiceRange.setVisible(true);
  const generation = ++metersGeneration;
  meters = defaultVoiceRangeMeters;
  void retryRpc(
    'voice range distances',
    () => server.voice.meters.call(undefined, undefined, { timeout: 6500 }),
    () => generation !== metersGeneration,
  )
    .then((value) => {
      if (generation === metersGeneration) meters = value;
    })
    .catch((error) => {
      if (generation === metersGeneration)
        log('CyberRP: voice range distances unavailable', error);
    });
});
const stopVoiceHalo = () => {
  metersGeneration++;
  halo.stop();
};
clientApi.handle.on('playerDropped', stopVoiceHalo);
mp.events.on('resourceStop', stopVoiceHalo);
clientApi.handle.on('playerDropped', () => voiceRange.setVisible(false));
let lipsyncPreview: ReturnType<typeof setTimeout> | undefined;
let lipsyncPreviewAuto = false;
function cycleVoice() {
  voiceRange.cycle();
  halo.show(meters[voiceRange.get()]);
  log(`CyberRP: [keys] voice range ${voiceRange.get()}`);
  if (lipsyncPreviewAuto)
    lipsync.setSpeaking(
      'self',
      () => selfTargets(mp),
      voiceRangeProfile[voiceRange.get()],
    );
}
/** rplipsyncpreview [talk|shout|auto] [seconds 1-60] | rplipsyncpreview stop: V's mouth, without voice */
mp.commands.add('rplipsyncpreview', (_id, args) => {
  if (lipsyncPreview !== undefined) clearTimeout(lipsyncPreview);
  lipsyncPreview = undefined;
  lipsyncPreviewAuto = false;
  lipsync.setSpeaking('self', () => selfTargets(mp), null);
  if (args[0] === 'stop') return;
  const profile: MouthProfileName =
    args[0] === 'talk' || args[0] === 'shout'
      ? args[0]
      : voiceRangeProfile[voiceRange.get()];
  const auto = args[0] === 'auto';
  const seconds = Number(args[auto || args[0] === profile ? 1 : 0] ?? 4);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 60) {
    log(
      'CyberRP: usage: rplipsyncpreview [talk|shout|auto] [seconds 1-60] | rplipsyncpreview stop',
    );
    return;
  }
  lipsyncPreviewAuto = auto;
  log(
    auto
      ? `CyberRP: lipsync preview auto ${seconds} s (${profile})`
      : `CyberRP: lipsync preview ${profile} ${seconds} s`,
  );
  lipsync.setSpeaking('self', () => selfTargets(mp), profile);
  lipsyncPreview = setTimeout(() => {
    lipsyncPreview = undefined;
    lipsyncPreviewAuto = false;
    lipsync.setSpeaking('self', () => selfTargets(mp), null);
  }, seconds * 1000);
});

const outfitGesture = createOutfitGesture({
  blocked: () => {
    const actor = mp.game.GetPlayerObject();
    return !actor || !clientApi.handle.getPlayer()?.characterId || actor.IsDead() || !!mp.game.GetMountedVehicle(actor) ||
      (actor as unknown as PlayerPuppet).IsInCombat() || walkSmoking.busy() || seatedSmoking.busy() ||
      smoking.smoking() || emotePending || !!activeEmote || emotePlayer.isPlaying();
  },
  play: () => {
    closeInventory();
    meals.stop(mp.network.getLocalPlayerId());
    return outfitArms.play(mp.network.getLocalPlayerId());
  },
  progress: value => { if (pageReady) browser.cyberrp.outfitProgress.trigger(value); },
  stop: () => outfitArms.stop(mp.network.getLocalPlayerId()),
  finish: async token => {
    try { await server.outfit.finish.call(token); }
    catch (error) { log('CyberRP: outfit finish failed', error); }
  },
  cancel: token => { void server.outfit.cancel.call(token).catch(error => log('CyberRP: outfit cancel failed', error)); },
  later: setTimeout, every: setInterval,
});
clientApi.handle.on('playerDropped', outfitGesture.cancel);
mp.events.on('resourceStop', outfitGesture.cancel);
mp.game.onLocalPlayerSpawned(outfitGesture.cancel);

async function selectEmote(selection: EmoteSelection, quick = false) {
  if (selection !== null) outfitGesture.cancel();
  const looping = selection !== null && typeof selection === 'object';
  const emote = looping ? selection.emote : selection;
  if (looping && !getWorkspot(selection.emote)) return false;
  if (emote && getWorkspot(emote)?.consumable && (!consumablesEnabled() || walkSmoking.busy() || seatedSmoking.busy())) return false;
  const character = clientApi.handle.getPlayer()?.characterId;
  if (
    !character ||
    emotePending ||
    (selection !== null && places.seated() !== null) ||
    (!quick && screens.state.view.emoteMenu !== true)
  )
    return false;
  const session = emoteSession;
  emotePending = true;
  try {
    clearEmoteTimer();
    activeEmote = null;
    if (
      !(await emotePlayer.select(emote, looping)) ||
      session !== emoteSession ||
      clientApi.handle.getPlayer()?.characterId !== character
    ) {
      if (clientApi.handle.getPlayer()?.characterId === character) {
        void server.emotes.set
          .call(null)
          .catch((error) => log('CyberRP: could not clear the emote', error));
      }
      return false;
    }
    if (!(await server.emotes.set.call(selection))) {
      await emotePlayer.select(null);
      return false;
    }
    if (
      session !== emoteSession ||
      clientApi.handle.getPlayer()?.characterId !== character
    )
      return false;
    activeEmote = emote;
    activeEmoteLoop = looping;
    emoteStartedAt = Date.now();
    if (emote) {
      emoteTimer = setInterval(() => {
        const actor = mp.game.GetPlayerObject();
        if (
          actor &&
          !actor.IsDead() &&
          !mp.game.GetMountedVehicle(actor) &&
          emotePlayer.isPlaying()
        )
          return;
        clearEmoteTimer();
        activeEmote = null;
        void emotePlayer.select(null);
        void server.emotes.set
          .call(null)
          .catch((error) => log('CyberRP: could not clear the emote', error));
      }, 300);
    }
    screens.closeEmotes();
    return true;
  } catch (error) {
    log('CyberRP: emote request failed', error);
    await emotePlayer.select(null);
    return false;
  } finally {
    emotePending = false;
  }
}

function toggleEmotes() {
  if (screens.state.view.emoteMenu === true) screens.closeEmotes();
  else if (!unconscious) screens.showEmotes(activeEmote, activeEmote !== null && activeEmoteLoop, consumablesEnabled());
}

// Any non-menu key (move, jump, crouch, weapon, attack) ends the local emote.
// The emote timer then sees it stopped and clears the server state.
let emoteStartedAt = 0;
mp.game.onInputKeyEvent((action, key) => {
  if (activeEmote === null || emotePending || Date.now() - emoteStartedAt < 300)
    return;
  if (
    screens.state.route !== '/' ||
    screens.state.view.emoteMenu === true ||
    screens.state.view.adminMenu === true ||
    screens.state.view.inventoryMenu === true
  )
    return;
  if (!interruptsEmote(action, key)) return;
  log(`CyberRP: emote ${activeEmote} stopped by key ${key}`);
  void emotePlayer.select(null);
});

let openingAdmin = false;
function toggleAdmin() {
  if (screens.state.view.adminMenu === true) {
    screens.closeAdmin();
    return;
  }
  const characterId = clientApi.handle.getPlayer()?.characterId;
  if (
    characterId === undefined ||
    openingAdmin ||
    screens.state.view.emoteMenu === true ||
    screens.state.view.inventoryMenu === true ||
    screens.state.view.holoMap === true
  )
    return;
  openingAdmin = true;
  void server.admin.menuState
    .call()
    .then((flight) => {
      if (
        flight &&
        clientApi.handle.getPlayer()?.characterId === characterId &&
        (unconscious || keysFree())
      ) {
        if (flight.issues?.length) log('CyberRP: components ' + flight.issues.join(', '));
        screens.showAdmin(flight, adminTools.godmodeEnabled());
      }
    })
    .catch((error) =>
      log('CyberRP: ouverture du menu administration impossible', error),
    )
    .finally(() => {
      openingAdmin = false;
    });
}

// Lot 6: F faces another player (only then: F keeps its native role otherwise), F5 the organisations panel.
const JOBS_NEARBY = 3.5;
const jobsKeys = createJobsKeys({
  free: keysFree,
  current: () =>
    (
      screens.state.view.jobs as
        | { mode?: 'interact' | 'prompt' | 'panel' }
        | undefined
    )?.mode,
  playerNearby: () => {
    try {
      const origin = mp.game.GetPlayer()?.GetWorldPosition();
      if (!origin) return false;
      const self = mp.network.getLocalPlayerId();
      for (const gameId of mp.network.getStreamedPlayers()) {
        const id = mp.network.getPlayerId(gameId);
        if (id <= 0 || id === self) continue;
        const entity = Object.assign(new mp.game.entEntityID(), {
          hash: gameId,
        });
        const point =
          mp.game.ScriptGameInstance.FindEntityByID(entity)?.GetWorldPosition();
        if (
          point &&
          Math.hypot(
            point.x - origin.x,
            point.y - origin.y,
            point.z - origin.z,
          ) <= JOBS_NEARBY
        )
          return true;
      }
    } catch (error) {
      log('CyberRP: [jobs] nearby check failed', error);
    }
    return false;
  },
  look: () => {
    const p = mp.game.GetPlayer()?.GetWorldPosition();
    const f =
      mp.game.ScriptGameInstance.GetCameraSystem().GetActiveCameraForward();
    return p && f
      ? {
          origin: { x: p.x, y: p.y, z: p.z },
          forward: { x: f.x, y: f.y, z: f.z },
        }
      : undefined;
  },
  menu: (look) => server.jobs.menu.call(look),
  show: (view) => { if (!unconscious) screens.showJobs(view as unknown as Record<string, unknown>); },
  close: () => screens.closeJobs(),
  log,
});
const trunkStatesSeen = new Map<number, string>();
let trunkPlate: string | null = null;
const closeTrunkScreen = () => {
  if (trunkPlate) vehicleLocks.closeNative(trunkPlate);
  trunkPlate = null;
  screens.closeTrunk();
};
const vehicleLocks = createVehicleLocks({
  game: {
    entity: (netId) => {
      const hash = mp.network.getVehicleGameId(netId);
      if (!hash || hash === -1) return undefined;
      const entity = mp.game.ScriptGameInstance.FindEntityByID(
        Object.assign(new mp.game.entEntityID(), { hash }),
      ) as any;
      if (!entity?.GetVehiclePS) return undefined;
      return {
        lock: () => entity.GetVehiclePS().QuestLockAllVehDoors(),
        unlock: () => {
          const ps = entity.GetVehiclePS();
          ps.UnlockAllVehDoors();
          for (let door = 0; door < 6; door++)
            ps.SetDoorInteractionState(door, 0, 'cyberrp');
        },
        destroyed: () => entity.IsDestroyed() === true,
        closeTrunk: () => {
          const ps = entity.GetVehiclePS();
          try {
            ps.CloseAllVehDoors(false);
            return;
          } catch (error) {
            log('CyberRP: [vehicles] CloseAllVehDoors failed', error);
          }
          for (const slot of ['trunk', 'hood']) {
            const evt = Object.assign(new (mp.game as any).VehicleDoorClose(), {
              slotID: slot,
            });
            entity.QueueEvent(evt);
          }
        },
        trunkOpen: () => {
          try {
            const ps = entity.GetVehiclePS();
            const states = [4, 5].map(
              (door) => ps.GetDoorState(door) as unknown,
            );
            const seen = JSON.stringify(states);
            if (trunkStatesSeen.get(netId) !== seen) {
              trunkStatesSeen.set(netId, seen);
              log(
                'CyberRP: [vehicles] trunk/hood door states ' +
                  netId +
                  ' ' +
                  seen,
              );
            }
            return states.some(
              (state) => state === 1 || String(state) === 'Open',
            );
          } catch (error) {
            if (!trunkStatesSeen.has(-netId)) {
              trunkStatesSeen.set(-netId, 'error');
              log('CyberRP: [vehicles] door state unavailable', error);
            }
            return false;
          }
        },
      };
    },
  },
  free: keysFree,
  toggleLock: () => server.vehicles.toggleLock.call(),
  trunkAt: () => server.vehicles.trunkAt.call(),
  openTrunk: (plate) => {
    if (unconscious) return;
    trunkPlate = plate;
    screens.showTrunk(plate);
  },
  reportDestroyed: (netId) => server.vehicles.destroyedReport.call(netId),
  notify: (key) => {
    if (key !== 'none' && pageReady)
      browser.cyberrp.notify.trigger({
        key: `vehicles.notice.${key}`,
        tone: key === 'locked' ? 'success' : 'info',
      });
  },
  setTimer: (fn, ms) => {
    setTimeout(fn, ms);
  },
  log,
});
mp.events.on('vehicleStreamIn', (netId: number) =>
  vehicleLocks.streamIn(netId),
);
const doorSync = createDoorSync({find: findDoor, read: readState, apply, now: Date.now, log});
let doorMessage: DoorSyncMessage | undefined;
let doorTimer: ReturnType<typeof setInterval> | undefined;
let removeDoorKey: (() => void) | undefined;
const doorPrompt = createDoorPrompt({
  target: () => {
    if (!doorMessage?.items.length || !clientApi.handle.getPlayer()?.characterId) return;
    const aimed = aimedDoor();
    return aimed && doorSync.wanted(aimed.hash);
  },
  position: () => mp.game.GetPlayer()?.GetWorldPosition(),
  range: () => doorMessage?.config.range ?? 0,
  show: action => {
    if (doorMessage) help.show('cyberrp', 'cyberrp:door', {
      action: doorMessage.sharedKey ? 'cyberrp:vehicles.lock' : 'cyberrp:doors.toggle',
      text: doorMessage.prompts[action],
    });
  },
  hide: () => help.hide('cyberrp', 'cyberrp:door'),
  toggle: hash => {
    void server.doors.toggle.call({ hash }).catch(error => log('CyberRP: door toggle failed', error));
  },
});
const doorAimTimer = setInterval(doorPrompt.poll, 150);
mp.events.on('resourceStop', () => clearInterval(doorAimTimer));
function tickDoors() {
  if (!doorMessage?.items.length || !clientApi.handle.getPlayer()?.characterId) return;
  const position = mp.game.GetPlayer()?.GetWorldPosition();
  if (position) doorSync.tick(position, doorMessage.config.refreshRadius);
}
function receiveDoors(message?: DoorSyncMessage) {
  clearInterval(doorTimer);
  doorPrompt.clear();
  if (message?.config.toggleKey !== doorMessage?.config.toggleKey || message?.sharedKey !== doorMessage?.sharedKey) {
    removeDoorKey?.();
    removeDoorKey = message && !message.sharedKey ? keys.register('cyberrp', {
      id: 'cyberrp:doors.toggle', defaultKey: message.config.toggleKey, category: 'general',
      label: coreUiText('client.doorToggle'),
      onPress: () => doorPrompt.press(),
    }) : undefined;
  }
  doorMessage = message;
  doorSync.set(message?.items ?? []);
  if (message?.items.length) {
    doorTimer = setInterval(tickDoors, message.config.refreshSeconds * 1000);
    tickDoors();
  }
}
mp.events.on('resourceStop', () => receiveDoors());
clientApi.handle.on('playerDropped', () => receiveDoors());
const vehiclePoll = setInterval(() => vehicleLocks.pollDestroyed(), 2000);
const trunkPoll = setInterval(() => vehicleLocks.pollTrunks(), 300);
mp.events.on('resourceStop', () => {
  clearInterval(vehiclePoll);
  clearInterval(trunkPoll);
});
clientApi.handle.on('playerDropped', () => {
  trunkPlate = null;
  vehicleLocks.reset();
  screens.closeTrunk();
});
const coreKeys = registerCoreActions(keys, {
  interact: jobsKeys.interact,
  panel: jobsKeys.panel,
  emotes: toggleEmotes,
  quickAction: quickInteractionAction,
  admin: toggleAdmin,
  showcase: () => {
    if (screens.state.view.showcase) return screens.closeShowcase();
    const key = keys.keyOf('cyberrp:ui.showcase');
    if (key && keysFree()) {
      // CEF takes the keyboard, so the game may not receive the matching key-up.
      keys.release(key);
      screens.showShowcase(EInputKey[key as keyof typeof EInputKey]);
    }
  },
  third: thirdPerson.press,
  thirdRelease: thirdPerson.release,
  variant: thirdPerson.variant,
  voice: cycleVoice,
  lock: () => {
    const lockVehicle = () => { void vehicleLocks.key(vehicleLocks.keys().lock); };
    if (doorMessage?.sharedKey) doorPrompt.press(lockVehicle);
    else lockVehicle();
  },
  trunk: () => {
    void vehicleLocks.key(vehicleLocks.keys().trunk);
  },
  keybinds: () => {
    if (screens.state.view.keybinds !== undefined) keybindsScreen.close();
    else keybindsScreen.open();
  },
});
mp.events.onCef('cyberrp:showcase-close', screens.closeShowcase);
let adminKeyRevision = 0;
function refreshAdminKeys() {
  const revision = ++adminKeyRevision;
  const character = clientApi.handle.getPlayer()?.characterId;
  if (!character) return;
  void retryRpc(
    '[keys] admin permission',
    () => server.admin.menuState.call(),
    () =>
      revision !== adminKeyRevision ||
      character !== clientApi.handle.getPlayer()?.characterId,
  )
    .then((state) => {
      if (
        revision === adminKeyRevision &&
        character === clientApi.handle.getPlayer()?.characterId
      ) {
        coreKeys.adminAllowed(state !== null);
        if (!state) screens.closeShowcase();
      }
    })
    .catch((error) =>
      log('CyberRP: [keys] admin permission refresh failed', error),
    );
}
clientApi.handle.on('playerLoaded', refreshAdminKeys);
const keybindsScreen = createKeybindsScreen({
  registry: keys,
  free: keysFree,
  loaded: () => !!clientApi.handle.getPlayer()?.characterId,
  isOpen: () => screens.state.view.keybinds !== undefined,
  show: screens.showKeybinds,
  close: screens.closeKeybinds,
  maxQuickEmotes: () => keysConfig.maxQuickEmotes,
  view: (view) => {
    if (pageReady) browser.keys.view.trigger(view);
  },
  captured: (key) => {
    if (pageReady) browser.keys.captured.trigger(key);
  },
  capturing: (on) => {
    keyCapturing = on;
  },
  currentEmote: () => activeEmote,
  selectEmote: (selection) => selectEmote(selection, true),
  log,
});
clientApi.handle.on('playerDropped', keybindsScreen.close);
mp.commands.add('raccourcis', () => keybindsScreen.open());
mp.commands.add('keybinds', () => keybindsScreen.open());
// No line in the game's pause menu: the game keeps an added line in its list but never draws it,
// and the first Escape after a launch showed an empty pause menu while it was there (2026-12-11).
// F9 (`cyberrp:keys.open`) and the F8 commands open the screen instead.
mp.game.onInputKeyEvent((action, key) => {
  const name = EInputKey[key];
  if (!name || keybindsScreen.input(action, name)) return;
  if (action === EInputAction.IACT_Press) keys.press(name, keyGuard);
  else if (action === EInputAction.IACT_Release) keys.release(name);
});
const jobsPoll = setInterval(() => jobsKeys.poll(Date.now()), 500);
clientApi.handle.on('playerDropped', () => {
  jobsKeys.reset();
  screens.closeJobs();
});
mp.events.on('resourceStop', () => clearInterval(jobsPoll));

const needs = createNeedsClient({
  loaded: () => !!clientApi.handle.getPlayer()?.characterId,
  down: () => unconscious,
  hidden: () => scene.isActive() || keyLoading || !!arrivalTicket || nativeLoadingState(mp.game).active,
  playerDown: adminTools.playerDown,
  hud: scene.needsHud,
  draw: view => { if (pageReady) browser.cyberrp.needs.trigger(view); },
  log,
  keys,
});
const death = createDeathClient({
  keys, tools: adminTools, log,
  characterId: () => clientApi.handle.getPlayer()?.characterId,
  loading: () => keyLoading || !!arrivalTicket || nativeLoadingState(mp.game).active,
  moving: () => currentRescue !== undefined || travelling || !!arrivalTicket,
  noclip: adminNoclip.active,
  changed(down) {
    unconscious = down;
    clientApi.down(down);
    needs.refreshHud();
    if (!down) return;
    keys.releaseAll();
    menus.closeAll();
    closeInventory();
    holoScreen.close();
    screens.closeAdmin();
    screens.closeJobs();
    screens.closeEmotes();
    closeTrunkScreen();
    keybindsScreen.close();
    screens.closeShowcase();
    outfitGesture.cancel();
  },
  draw: view => { if (pageReady) browser.cyberrp.death.trigger(view); },
});
clientApi.handle.on('playerDropped', () => {
  currentRescue = undefined;
  travelling = false;
  death.reset();
  needs.reset();
});
clientApi.handle.on('playerLoaded', death.loaded);
mp.game.onLocalPlayerSpawned(death.spawned);
mp.events.on('cyberrp:appearanceRestored', death.restored);
mp.events.on('resourceStop', death.stop);
mp.events.on('resourceStop', needs.stop);
mp.game.onLocalPlayerSpawned(needs.refreshHud);

const bodyReporter = createBodyReporter({
  read: readBodySex,
  send: (sex) => server.creation.reportBody.call({ sex }),
  log,
  setTimer: (fn, ms) => setTimeout(fn, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
});

// Everything below registers synchronously while the script loads: the
// runtime only delivers events (and exports) to listeners present by then.

r.apply(
  buildClientRouter(
    buildHandlers({
      screens,
      scene,
      clientApi,
      tokens,
      locales,
      nativeLanguage,
      beforeSpawn: () => {
        arrivalTicket?.end();
        arrivalTicket = loading.start({
          title: 'loading.character',
          detail: 'loading.spawnDetail',
          timeoutMs: 85000,
        });
      },
      spawn: (position, yaw, bodySex) => {
        const ticket = arrivalTicket;
        const current = ++arrivalGeneration;
        const isCurrent = () => current === arrivalGeneration;
        void spawnAt(mp, position, yaw, bodySex, log)
          .then(async (spawned) => {
            if (!spawned) {
              throw new Error('the game refused to spawn the character');
            }
            setTimeout(() => sampleSpawnPosition('2 s after request'), 2000);
            setTimeout(() => sampleSpawnPosition('12 s after request'), 12000);
            const arrived = await waitForArrival(
              mp.game,
              position,
              isCurrent,
              25000,
              (progress) => {
                if (typeof progress === 'number') ticket?.update({ progress });
              },
            );
            if (!arrived && isCurrent())
              throw new Error('spawn arrival was not confirmed');
            if (arrived && isCurrent())
              void inventory
                .arrived()
                .catch((error) =>
                  log('CyberRP: inventory arrival failed', error),
                );
          })
          .catch((error) => {
            if (!isCurrent()) return;
            log('CyberRP: spawning the character failed', error);
            browser.cyberrp.setLoadingError.trigger('loading.spawnFailed');
          })
          .finally(() => {
            ticket?.end();
            if (arrivalTicket === ticket) arrivalTicket = undefined;
          });
      },
      teleport: (position, yaw) => {
        if (currentRescue !== undefined) return;
        const current = ++travelGeneration;
        const isCurrent = () => current === travelGeneration;
        travelling = true;
        void moveTo(position, yaw, isCurrent, false)
          .then(actual => {
            if (!actual && isCurrent()) browser.cyberrp.setLoadingError.trigger('loading.travelFailed');
          })
          .catch(error => {
            if (!isCurrent()) return;
            log('CyberRP: teleport timing failed', error);
            browser.cyberrp.setLoadingError.trigger('loading.travelFailed');
          })
          .finally(() => { if (isCurrent()) travelling = false; });
      },
      adminPosition: (serverPosition) => {
        let position: Vector3 | undefined;
        try {
          position = mp.game.GetPlayer()?.GetWorldPosition();
        } catch (error) {
          log('CyberRP: lecture de la position de V impossible', error);
        }
        const local = formatPosition(position);
        const remote = formatPosition(serverPosition);
        log(
          `CyberRP: position de V ${local ?? 'indisponible'} | serveur ${remote ?? 'indisponible'}`,
        );
        if (screens.state.view.adminMenu === true) {
          browser.cyberrp.setAdminPosition.trigger({
            local: local ?? '',
            remote: remote ?? '',
          });
        }
      },
      adminNoclip: adminNoclip.setEnabled,
      adminNoclipProtection: adminNoclip.setProtected,
      adminStealthVisibility: stealthVisibility.setHidden,
      adminFlightState: screens.setAdminFlight,
      unstuck: ({ requestId, position, yaw }) => {
        const characterId = clientApi.handle.getPlayer()?.characterId;
        if (characterId === undefined) return;
        adminNoclip.stop();
        currentRescue = requestId;
        const isCurrent = () =>
          currentRescue === requestId &&
          clientApi.handle.getPlayer()?.characterId === characterId;
        travelGeneration++;
        travelling = false;
        void moveTo(position, yaw, isCurrent, true)
          .then((actual) => {
            if (actual)
              return server.admin.confirmUnstuck.call({
                requestId,
                position: actual,
              });
            if (isCurrent())
              log('CyberRP: arrivée au point de déblocage non confirmée.');
          })
          .catch((error) => log('CyberRP: déblocage échoué', error))
          .finally(() => {
            if (isCurrent()) currentRescue = undefined;
          });
      },
      leaveDraft: draftLoading.cancel,
      onCreationShown: (stepId) => {
        draftLoading.show(stepId);
        bodyReporter.onCreationShown(stepId);
      },
    }),
    screens.closeAdmin,
    adminTools,
    clientApi.invokeCallback,
    adminTags,
    {
      close: screens.closeEmotes,
      select: selectEmote,
      update: updateRemoteEmote,
    },
    applyThirdPersonPermission,
    inventoryScreen,
    updateRemoteHolster,
    holoMapScreen,
    resourcePoints.set,
    {
      proposal: jobsKeys.proposal,
      close: () => screens.closeJobs(),
      computer: () => {
        const at = mp.game.GetPlayer()?.GetWorldPosition();
        return (
          (at && money.computerNear({ x: at.x, y: at.y, z: at.z }, 3)) ?? null
        );
      },
    },
    {
      doors: receiveDoors,
      state: vehicleLocks.state,
      closeTrunk: closeTrunkScreen,
      locate: (point) => holoGps.set(point),
    },
    {
      ...keybindsScreen,
      serverActions: (list) => {
        keys.releaseOwner('server');
        if (!clientApi.handle.getPlayer()?.characterId) return;
        for (const def of list) {
          try {
            keys.register('server', {
              ...def,
              onPress: () => {
                void server.keys.press
                  .call({ id: def.id })
                  .catch((error) =>
                    log('CyberRP: [keys] server press failed', error),
                  );
              },
              onRelease: () => {
                void server.keys.release
                  .call({ id: def.id })
                  .catch((error) =>
                    log('CyberRP: [keys] server release failed', error),
                  );
              },
            });
          } catch (error) {
            log('CyberRP: [keys] server action registration failed', error);
          }
        }
        refreshAdminKeys();
        log(`CyberRP: [keys] received ${list.length} server actions`);
      },
      config: (config) => {
        keysConfig = config;
        keys.refresh();
        log('CyberRP: [keys] config received');
      },
    },
    {
      notify: notifications.show,
      announce: (a) => {
        if (pageReady) browser.cyberrp.announcement.trigger(a);
      },
      config: (config) => {
        uiConfig = config;
        if (pageReady)
          browser.cyberrp.setMaxNotifications.trigger(config.maxNotifications);
      },
      menuOpen: menus.openFromServer,
      menuClose: menus.closeFromServer,
      menuSelect: menus.select,
      menuChange: menus.change,
      menuClosed: menus.closed,
    },
    updateEyeGlow,
    updateInteraction,
    async on => {
      if (!on) { walkSmoking.stop(false); seatedSmoking.stop(false); smoking.stop(); return true; }
      if (!interactionOptions().cigarette) return false;
      outfitGesture.cancel();
      meals.stop(mp.network.getLocalPlayerId());
      if (!places.seated()) return walkSmoking.start();
      return seatedSmoking.start();
    },
    event => {
      if (!clientApi.handle.getPlayer()?.characterId) return;
      if (event.kind === 'outfit') outfitArms.update(event.playerId, event.startedAt, event.stopped);
      else void meals.update(event);
    },
    event => { void outfitGesture.start(event); },
    death,
    needs,
  ),
);

mp.exports('getApi', () => clientApi.handle);
mp.game.onLocalPlayerSpawned(() => {
  if (walkSmoking.smoking() && !places.seated()) {
    void server.interactions.set.call(null).catch(error => log('CyberRP: spawn smoke cleanup failed', error));
  }
  resetUpperBody();
  upperActor = mp.game.GetPlayerObject() ?? undefined;
  if (upperActor) void upper.warm(upperActor);
});
mp.game.onLocalPlayerSpawned(() =>
  setTimeout(() => sampleSpawnPosition('local player spawned'), 0),
);

// `domReady` reaches every resource with the name of the one whose page is ready.
mp.events.onCef('domReady', (resource: string) => {
  if (resource !== PAGE_RESOURCE) return;
  pageReady = true;
  death.refresh();
  needs.refresh();
  loading.draw(true);
  screens.onPageReady();
  keybindsScreen.refresh();
  holoScreen.onPageReady();
  voiceRange.refresh();
  help.refresh();
  browser.cyberrp.setMaxNotifications.trigger(uiConfig.maxNotifications);
  inventory.refreshQuickHud();
  browser.cyberrp.setHolsterFamilies.trigger(holsterFamilies);
});

// "Connecting to the server..." until the first order of the server, which is
// also what a player sees while the core restarts and resumes them.
// in the language of the last session, before the server says anything
const startLocale = savedLocale();
if (startLocale) {
  // Before the server speaks: its texts are not here yet, so a language other
  // than fr/en shows the bundled English until they arrive.
  const known = startLocale === 'fr' || startLocale === 'en';
  if (!known) {
    setCoreTexts(startLocale, {}, 'en');
    setFallbackLocale('en');
  }
  screens.setLocale({ locale: startLocale, defaultLocale: known ? startLocale : 'en', locales: [], texts: {} });
}
screens.showConnecting();

mp.game.onceGameLoaded(() => {
  // Absent keys are left out: the native transport would send them as null.
  const token = tokens.load();
  const locale = savedLocale();
  server.session.hello
    .call({
      ...(token ? { token } : {}),
      ...(locale ? { locale } : {}),
    })
    .catch((err: unknown) => log('CyberRP: session.hello failed', err));

  // Night City's time and weather for the header of the creation screens
  const time = mp.game.ScriptGameInstance.GetTimeSystem();
  const weather = mp.game.ScriptGameInstance.GetWeatherSystem();
  // GameTime's static helpers are declared but absent at runtime: the struct's
  // `seconds` (since the start of the game) is read instead.
  const daySeconds = () => {
    const seconds = time.GetGameTime().seconds;
    if (typeof seconds !== 'number')
      throw new TypeError(`GameTime.seconds is ${typeof seconds}`);
    return seconds % 86_400;
  };
  startClockPush(
    {
      hours: () => Math.floor(daySeconds() / 3600),
      minutes: () => Math.floor(daySeconds() / 60) % 60,
      weather: () => {
        try {
          return weather.GetWeatherState()?.name;
        } catch (err) {
          log('CyberRP: reading the weather failed', err);
          return undefined;
        }
      },
    },
    (clock) => browser.cyberrp.setClock.trigger(clock),
    log,
  );
});

// Lets SDKs of other resources re-attach their listeners after a restart.
mp.events.emit('cyberrp:started');
