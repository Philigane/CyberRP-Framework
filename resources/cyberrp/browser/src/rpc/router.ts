import type { LocaleState } from '../../../shared/locale';
import { MpEnv } from '@cybermp/rpc-browser';
import { type } from '@cybermp/rpc-router/server';
import type {
  LoadingScreenOptions,
  NotificationTone,
} from '@cyberrp/sdk/types';
import type { AdminFlightState } from '../../../server/src/admin/commands';
import type { HolsterFamily } from '../../../server/src/inventory/holster';
import { viewSchema } from '../../../server/src/inventory/schemas';
import type {
  HoloDestination,
  HoloPin,
  HoloPose,
} from '../../../shared/holo-map';
import type { CapturedKey, KeybindsView } from '../../../shared/keybinds';
import type { ScreenTag } from '../../../shared/player-tags';
import type { Announcement } from '../../../shared/admin-tools';
import type { ResolvedNotification, ShownHelp } from '../../../shared/ui';
import type { VoiceRange } from '../../../shared/voice-range';
import type { Locale } from '../i18n';
import { resolveRoute } from '../lib/views';
import { navigateTo } from '../navigation';
import { keybinds } from '../store/keybinds';
import type { QuickItems } from '../store/ui';
import { ui, uiActions } from '../store/ui';
import { r } from './rpc-router';

/**
 * What the cyberrp client script triggers on this page. The client's
 * `browser` router client is typed with `BrowserRouter` (see
 * client/src/rpc/browser.ts), so a change here that the client does not
 * follow fails to compile.
 */
export const rpcRouter = {
  keys: {
    view: r.procedure.input(type<KeybindsView>()).handler((c) => {
      if (c.packet.source.env === MpEnv.CLIENT) keybinds.view = c.data;
    }),
    captured: r.procedure.input(type<CapturedKey>()).handler((c) => {
      if (c.packet.source.env === MpEnv.CLIENT) keybinds.captured = c.data;
    }),
  },
  inventory: {
    changed: r.procedure
      .input(viewSchema)
      .validate({ input: true })
      .handler((c) => {
        if (c.packet.source.env !== MpEnv.SERVER)
          throw new Error('CyberRP: invalid inventory view source');
        ui.view.inventory = c.data;
      }),
  },
  /** what the client script shows on the holo map while it is open */
  holoMap: {
    pose: r.procedure.input(type<HoloPose>()).handler(({ data }) => {
      ui.holoMap.pose = data;
    }),
    pins: r.procedure.input(type<HoloPin[]>()).handler(({ data }) => {
      ui.holoMap.pins = data;
    }),
    destination: r.procedure
      .input(type<HoloDestination>())
      .handler(({ data }) => {
        ui.holoMap.destination = data;
      }),
    inputMode: r.procedure
      .input(type<'screen' | 'game'>())
      .handler(({ data }) => {
        ui.holoMap.inputMode = data;
      }),
  },
  cyberrp: {
    /** `path`: `/connecting`, `/login`, `/characters`, `/creation` or `/` (nothing) */
    navigate: r.procedure.input(type<string>()).handler(async (c) => {
      await navigateTo(resolveRoute(c.data, ui.view));
      ui.screenVersion++;
    }),
    /** payload of the screen: login error, character list or creation step */
    setView: r.procedure.input(type<Record<string, unknown>>()).handler((c) => {
      uiActions.setView(c.data);
    }),
    setLoadingError: r.procedure
      .input(type<string>())
      .handler(({ data }) => uiActions.setNotice(data, 6000, 'error')),
    /** A short game notice (a translation key), e.g. the vehicle lock. */
    notify: r.procedure
      .input(type<{ key: string; tone: NotificationTone }>())
      .handler(({ data }) => uiActions.setNotice(data.key, 2500, data.tone)),
    /** Lot 9: a notification already in the player's language (client SDK, server). */
    notification: r.procedure
      .input(type<ResolvedNotification>())
      .handler(({ data }) => {
        uiActions.pushNotification(data);
      }),
    /** F7: an admin announcement (server, to everyone or to this player). */
    announcement: r.procedure
      .input(type<Announcement>())
      .handler(({ packet, data }) => {
        if (packet.source.env === MpEnv.CLIENT) uiActions.pushAnnouncement(data);
      }),
    needs: r.procedure
      .input(type<import('../../../shared/needs').NeedsView | null>())
      .handler(({ packet, data }) => {
        if (packet.source.env === MpEnv.CLIENT) ui.needs = data;
      }),
    death: r.procedure
      .input(type<import('../../../shared/death').DeathView | null>())
      .handler(({ packet, data }) => {
        if (packet.source.env === MpEnv.CLIENT) ui.death = data;
      }),
    outfitProgress: r.procedure
      .input(type<import('../../../shared/outfit').OutfitProgress | null>())
      .handler(({ packet, data }) => {
        if (packet.source.env === MpEnv.CLIENT) ui.outfitProgress = data;
      }),
    setLoading: r.procedure
      .input(type<LoadingScreenOptions | null>())
      .handler(({ data }) => {
        ui.loadingScreen = data;
      }),
    setPlayerTags: r.procedure
      .input(type<ScreenTag[]>())
      .handler(({ data }) => {
        ui.playerTags = data;
      }),
    /** lot 6: shows or hides « C Quitter » over a terminal computer's close view */
    setCloseView: r.procedure.input(type<boolean>()).handler(({ data }) => {
      ui.closeView = data;
    }),
    /** lot 9: `notifications.max` of the server config */
    setMaxNotifications: r.procedure
      .input(type<number>())
      .handler(({ data }) => {
        ui.maxNotifications = data;
      }),
    /** lot 9: the full list of help prompts to draw */
    helps: r.procedure.input(type<ShownHelp[]>()).handler(({ data }) => {
      ui.helps = data;
    }),
    /** the voice range icon of the HUD; `null` hides it (no character in game) */
    setVoiceRange: r.procedure
      .input(type<VoiceRange | null>())
      .handler(({ data }) => {
        ui.voiceRange = data;
      }),
    /** the heal and throwable quick items next to the voice range; `null` hides them */
    setQuickItems: r.procedure
      .input(type<QuickItems | null>())
      .handler(({ data }) => {
        ui.quickItems = data;
      }),
    setHolsterFamilies: r.procedure
      .input(type<Record<string, HolsterFamily>>())
      .handler(({ data }) => {
        ui.holsterFamilies = data;
      }),
    setAdminPosition: r.procedure
      .input(type<{ local: string; remote: string }>())
      .handler((c) => {
        ui.adminPosition = c.data;
      }),
    setAdminFlight: r.procedure
      .input(type<AdminFlightState>())
      .handler(({ data }) => {
        if (ui.view.adminMenu === true) Object.assign(ui.view, data);
      }),
    setAdminGodmode: r.procedure.input(type<boolean>()).handler(({ data }) => {
      if (ui.view.adminMenu === true) ui.view.godmode = data;
    }),
    setLocale: r.procedure.input(type<LocaleState>()).handler((c) => {
      uiActions.setLocale(c.data);
    }),
    /** `key` is an i18n key; `fields` lists the messages of each invalid field */
    creationError: r.procedure
      .input(type<{ key: string; fields?: Record<string, string[]> }>())
      .handler((c) => {
        uiActions.setCreationError(c.data);
      }),
    draftRestored: r.procedure.handler(() => {
      uiActions.noticeDraftRestored();
    }),
    /** Night City's clock and weather, read from the game by the client */
    setClock: r.procedure
      .input(type<{ hours: number; minutes: number; weather?: string }>())
      .handler((c) => {
        uiActions.setClock(c.data);
      }),
  },
};

export type BrowserRouter = typeof rpcRouter;
