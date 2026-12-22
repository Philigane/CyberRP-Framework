import { needsState, needsStarve, needsSettings } from '../../../server/src/needs/schema';
import {deathState,deathSettings,wakeRequest,deathResume} from '../../../server/src/death/schema';
import { interactionState, upperBodyUpdate, type UpperBodyUpdate } from '../../../server/src/rpc/interaction-schema';
import type { InteractionState } from '../../../shared/interactions';
import { eyeGlowState, type EyeGlowState } from '../../../server/src/rpc/eye-glow-schema';
import { EInputKey } from '@cybermp/client-types/enums';
import {
  MpEnv,
  RpcApplyType,
  type RpcClientContext,
} from '@cybermp/rpc-client';
import { type InferRouterInputs, RpcRouter } from '@cybermp/rpc-router/server';
import type { ClientPlayerInfo, Locale } from '@cyberrp/sdk/types';
import { z } from 'zod';
import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import type { LocaleState } from '../../../shared/locale';
import type { AdminFlightState } from '../../../server/src/admin/commands';
import {
  groundPileSchema,
  mirrorSchema,
} from '../../../server/src/inventory/schemas';
import { proposalSchema } from '../../../server/src/jobs/schemas';
import { MAX_MAP_POINTS, mapPointSchema } from '../../../server/src/map/points';
import { machineFeedItemSchema } from '../../../server/src/money/schemas';
import {
  announcementSchema,
  healthRequest,
  localVehicle,
  positionSchema,
  vehicleArrival,
  vehicleCheck,
  vehiclePose,
  weatherRequest,
  weatherResult,
  worldUpdate,
} from '../../../server/src/rpc/admin-schemas';
import {
  callbackInput,
  callbackPayload,
} from '../../../server/src/rpc/callback-schema';
import type { ClientRouter as ServerSideClientRouter } from '../../../server/src/rpc/client';
import {
  emoteSelection,
  emoteState,
} from '../../../server/src/rpc/emote-schema';
import {
  type HolsterState,
  holsterState,
} from '../../../server/src/rpc/holster-schema';
import { aimedDoor } from '../doors/game';
import { doorTarget, doorSync, type DoorSyncMessage } from '../../../server/src/doors/schema';
import { vehiclesStateSchema } from '../../../server/src/rpc/schema';
import { actionDeclSchema } from '../../../server/src/ui/keys';
import {
  menuOpenSchema,
  menuPickSchema,
  menuTokenSchema,
  resolvedNotificationSchema,
  uiConfigSchema,
} from '../../../server/src/ui/schemas';
import type { EmoteSelection, EmoteState } from '../../../shared/emotes';
import type { MapPoint } from '../../../shared/holo-map';
import type { ProposalView } from '../../../shared/jobs-ui';
import type { KeyConfig } from '../../../shared/key-config';
import { maxTagDistance, minTagDistance } from '../../../shared/player-tags';
import type {
  ActionDecl,
  MenuDef,
  MenuValues,
  ResolvedNotification,
  UiConfig,
} from '../../../shared/ui';
import type { createAdminTags } from '../admin-tags';
import type { Announcement } from '../../../shared/admin-tools';
import type { createLocalAdminTools } from '../admin-tools';
import type { ClientApi } from '../api';
import type { createKeybindsScreen } from '../keys/screen';
import { machineFeed } from '../money';
import type { VehiclesState } from '../vehicles';
import { groundPiles, inventoryMirror, inventoryUse } from './inventory';
import { rpc } from './rpc';
import { optional } from './schema';
export const r = new RpcRouter<RpcClientContext>(rpc);

/** What each order of the server does, independent of the transport. */
export interface ClientHandlers {
  showLogin(input: { error?: string }): void;
  showCharacters(input: Record<string, unknown>): void;
  showCreation(input: {
    stepId: string;
    payload: Record<string, unknown>;
  }): void;
  creationError(input: {
    key: string;
    fields?: Record<string, string[]>;
  }): void;
  draftRestored(): void;
  spawn(input: {
    position: { x: number; y: number; z: number };
    yaw: number;
    bodySex?: 'male' | 'female' | undefined;
  }): void;
  teleport(input: {
    position: { x: number; y: number; z: number };
    yaw?: number;
  }): void;
  adminPosition(input: {
    position?: { x: number; y: number; z: number } | undefined;
  }): void;
  adminNoclip(enabled: boolean): void;
  adminNoclipProtection(enabled: boolean): void;
  adminStealthVisibility(playerIds: number[]): void;
  adminFlightState(state: AdminFlightState): void;
  unstuck(input: {
    requestId: number;
    position: { x: number; y: number; z: number };
    yaw: number;
  }): void;
  setLocale(state: LocaleState): void;
  remember(token: string): void;
  forget(): void;
  playerLoaded(info: ClientPlayerInfo): void;
  playerDropped(): void;
}

const zLocale = z.string().regex(LOCALE_CODE);
const zLocaleState = z.object({
  locale: zLocale,
  defaultLocale: zLocale,
  locales: z.array(z.object({ code: zLocale, name: z.string() })),
  texts: z.record(z.string(), z.string()),
  native: z.object({ enabled: z.boolean(), map: z.record(z.string(), z.string()) }).optional(),
});
const zVector3 = z.object({ x: z.number(), y: z.number(), z: z.number() });

/**
 * The procedures the cyberrp server triggers. Mirrors `clientContract` of the
 * server (resources/cyberrp/server/src/rpc/client.ts); the assertion at the
 * bottom of this file fails to compile when the two drift apart.
 */
export function buildClientRouter(
  h: ClientHandlers,
  closeAdmin: () => void,
  tools?: ReturnType<typeof createLocalAdminTools>,
  invokeCallback?: ClientApi['invokeCallback'],
  tags?: ReturnType<typeof createAdminTags>,
  animations?: {
    close(): void;
    select(selection: EmoteSelection): Promise<boolean>;
    update(state: EmoteState): void;
  },
  thirdPersonPermission?: (allowed: boolean) => void,
  inventoryScreen?: {
    close(): void;
    names(items: string[]): Record<string, string>;
    ctrl(): void;
    /** resolves to the state the view ended in, which can differ from the request */
    vview(on: boolean): Promise<boolean>;
    vviewAllowed(): boolean;
  },
  holsterUpdate?: (state: HolsterState) => void,
  holoMapScreen?: {
    close(): void;
    ctrl(): void;
    setDestination(point: { x: number; y: number; z: number }): void;
    clearDestination(): void;
  },
  mapPoints?: (points: MapPoint[]) => void,
  jobsUi?: {
    proposal(view: ProposalView | null): void;
    close(): void;
    /** F7: the world computer the admin stands at, made into a terminal. */
    computer(): { x: number; y: number; z: number } | null;
  },
  vehiclesUi?: {
    doors?(message: DoorSyncMessage): void;
    state(state: VehiclesState): void;
    closeTrunk(): void;
    locate(point: { x: number; y: number; z: number }): void;
  },
  keysUi?: Pick<
    ReturnType<typeof createKeybindsScreen>,
    'bind' | 'capture' | 'captureKey' | 'reset' | 'addEmote' | 'removeEmote' | 'close'
  > & {
    config(config: KeyConfig): void;
    serverActions(list: ActionDecl[]): void;
  },
  uiHandlers?: {
    /** lot 9: a notification from the server */
    notify(n: ResolvedNotification): void;
    /** F7: an admin announcement from the server */
    announce(a: Announcement): void;
    /** lot 9: the `notifications` config of the server */
    config(config: UiConfig): void;
    /** lot 9: a server menu (server token), and the page's answers to the menu it draws (page token) */
    menuOpen(token: number, def: MenuDef): void;
    menuClose(token: number): void;
    menuSelect(token: number, item: string, values: MenuValues): void;
    menuChange(token: number, item: string, values: MenuValues): void;
    menuClosed(token: number): void;
  },
  eyeGlowUpdate?: (state: EyeGlowState) => void,
  interactionUpdate?: (state: InteractionState) => void,
  interactionSmoke?: (on: boolean) => boolean | Promise<boolean>,
  updateUpperBody?: (event: UpperBodyUpdate) => void,
  outfitStart?: (event: import('../../../shared/outfit').OutfitStart) => void,
  death?: ReturnType<typeof import('../death').createDeathClient>,
  needs?: ReturnType<typeof import('../needs').createNeedsClient>,
) {
  // ON, not REGISTER: the server triggers these orders, and rpc-core only
  // hands a trigger to ON handlers (a REGISTER one silently never runs).
  const p = () => r.procedure.method(RpcApplyType.ON).validate({ input: true });
  const request = () =>
    r.procedure.method(RpcApplyType.REGISTER).validate({ input: true });
  return {
    needs: {
      settings: p().input(needsSettings).handler(c => { if (c.packet.source.env === MpEnv.SERVER) needs?.settings(c.data); }),
      state: p().input(needsState).handler(c => { if (c.packet.source.env === MpEnv.SERVER) needs?.state(c.data); }),
      starve: p().input(needsStarve).handler(c => { if (c.packet.source.env === MpEnv.SERVER) needs?.starve(c.data.fraction); }),
    },
    death:{
      resume: p().input(deathResume).handler(c => {
        if (c.packet.source.env === MpEnv.SERVER) death?.resume(c.data);
      }),
      state:p().input(deathState).handler(c=>{if(c.packet.source.env===MpEnv.SERVER)death?.state(c.data);}),
      settings:p().input(deathSettings).handler(c=>{if(c.packet.source.env===MpEnv.SERVER)death?.settings(c.data);}),
      wake:request().input(wakeRequest).output(z.boolean()).handler(async c=>c.packet.source.env===MpEnv.SERVER && !!death && death.wake(c.data)),
    },
    keys: {
      bind: request()
        .input(
          z.object({
            id: z.string().max(160),
            key: z.string().max(64).nullable(),
            replace: z.boolean().optional(),
          }),
        )
        .output(
          z.union([
            z.object({ ok: z.literal(true) }),
            z.object({ ok: z.literal(false), reason: z.literal('forbidden') }),
            z.object({
              ok: z.literal(false),
              reason: z.literal('conflict'),
              with: z.string(),
            }),
          ]),
        )
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.BROWSER)
            throw new Error('CyberRP: [keys] invalid bind source');
          return (
            keysUi?.bind(c.data) ?? {
              ok: false as const,
              reason: 'forbidden' as const,
            }
          );
        }),
      capture: request()
        .input(z.object({ on: z.boolean() }))
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.BROWSER &&
            (keysUi?.capture(c.data) ?? false),
        ),
      /** Windows virtual-key code of a key the page caught: EInputKey uses the same numbers. */
      captureCode: request()
        .input(z.object({ code: z.number().int().min(0).max(255) }))
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.BROWSER &&
            (keysUi?.captureKey(EInputKey[c.data.code]) ?? false),
        ),
      reset: request()
        .input(z.object({ id: z.string().max(160).optional() }))
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.BROWSER &&
            (keysUi?.reset(c.data) ?? false),
        ),
      addEmote: request()
        .input(z.object({ emote: z.string().max(160), loop: z.boolean() }))
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.BROWSER &&
            (keysUi?.addEmote(c.data) ?? false),
        ),
      removeEmote: request()
        .input(z.object({ id: z.string().max(160) }))
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.BROWSER &&
            (keysUi?.removeEmote(c.data) ?? false),
        ),
      close: request().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) keysUi?.close();
      }),
      serverActions: p()
        .input(z.array(actionDeclSchema))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: [keys] invalid action list source');
          keysUi?.serverActions(c.data);
        }),
      config: p()
        .input(
          z.object({
            defaults: z.record(z.string(), z.string().nullable()),
            maxQuickEmotes: z.number(),
          }),
        )
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: [keys] invalid config source');
          keysUi?.config(c.data);
        }),
    },
    inventory: {
      mirror: p()
        .input(mirrorSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid inventory mirror source');
          inventoryMirror.receive(c.data);
        }),
      use: p()
        .input(z.string().min(1).max(256))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid inventory use source');
          inventoryUse.receive(c.data);
        }),
      // Nearby ground piles: the inventory module fills the server's bag objects with them.
      bags: p()
        .input(z.array(groundPileSchema).max(256))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid inventory bags source');
          groundPiles.receive(c.data);
        }),
    },
    jobs: {
      // A face-to-face proposal for this player (recruitment, invoice, fine); null closes the window.
      proposal: p()
        .input(proposalSchema.nullable())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid jobs proposal source');
          jobsUi?.proposal(c.data);
        }),
    },
    doors: {
      sync: p().input(doorSync).handler(c => {
        if (c.packet.source.env !== MpEnv.SERVER) throw new Error('CyberRP: invalid doors source');
        vehiclesUi?.doors?.(c.data);
      }),
    },
    vehicles: {
      // Owned vehicles of this dimension: lock state, access and the configured keys.
      state: p()
        .input(vehiclesStateSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid vehicles state source');
          vehiclesUi?.state(c.data);
        }),
      // « Localiser » at a garage terminal: the native GPS destination on the vehicle.
      locate: p()
        .input(z.object({ x: z.number(), y: z.number(), z: z.number() }))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid vehicles locate source');
          vehiclesUi?.locate(c.data);
        }),
    },
    trunkUi: {
      close: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) vehiclesUi?.closeTrunk();
      }),
    },
    jobsUi: {
      close: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) jobsUi?.close();
      }),
      computer: request()
        .output(
          z.object({ x: z.number(), y: z.number(), z: z.number() }).nullable(),
        )
        .handler((c) =>
          c.packet.source.env === MpEnv.BROWSER
            ? (jobsUi?.computer() ?? null)
            : null,
        ),
    },
    money: {
      // Nearby bank machines and their screens: the money module draws them on the drop points.
      machines: p()
        .input(z.array(machineFeedItemSchema).max(128))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid money machines source');
          machineFeed.receive(c.data);
        }),
    },
    mapPoints: {
      set: p()
        .input(z.array(mapPointSchema).max(MAX_MAP_POINTS))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid map points source');
          mapPoints?.(c.data);
        }),
    },
    /** browser -> client orders of the RP inventory screen (kept out of `inventory`, whose shape the server checks) */
    inventoryScreen: {
      close: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) inventoryScreen?.close();
      }),
      names: request()
        .input(z.array(z.string()).max(200))
        .output(z.record(z.string(), z.string()))
        .handler((c) =>
          c.packet.source.env === MpEnv.BROWSER
            ? (inventoryScreen?.names(c.data) ?? {})
            : {},
        ),
      ctrl: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) inventoryScreen?.ctrl();
      }),
      vview: request()
        .input(z.boolean())
        .output(z.boolean())
        .handler(async (c) =>
          c.packet.source.env === MpEnv.BROWSER
            ? ((await inventoryScreen?.vview(c.data)) ?? false)
            : false,
        ),
      vviewAllowed: request()
        .output(z.boolean())
        .handler((c) =>
          c.packet.source.env === MpEnv.BROWSER
            ? (inventoryScreen?.vviewAllowed() ?? false)
            : false,
        ),
    },
    /** browser -> client orders of the holo map */
    holoMap: {
      close: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) holoMapScreen?.close();
      }),
      ctrl: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) holoMapScreen?.ctrl();
      }),
      // zod numbers refuse NaN and infinities
      setDestination: p()
        .input(zVector3)
        .handler((c) => {
          if (c.packet.source.env === MpEnv.BROWSER)
            holoMapScreen?.setDestination(c.data);
        }),
      clearDestination: p().handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER)
          holoMapScreen?.clearDestination();
      }),
    },
    thirdPerson: {
      permission: p()
        .input(z.boolean())
        .handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER)
            thirdPersonPermission?.(c.data);
        }),
    },
    eyeGlow: {
      update: p().input(eyeGlowState).handler(c => {
        if (c.packet.source.env === MpEnv.SERVER) eyeGlowUpdate?.(c.data);
      }),
    },
    holster: {
      update: p()
        .input(holsterState)
        .handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) holsterUpdate?.(c.data);
        }),
    },
    outfit: {
      start: p().input(z.object({ token: z.string(), ms: z.number() })).handler(c => {
        if (c.packet.source.env === MpEnv.SERVER) outfitStart?.(c.data);
      }),
    },
    upperBody: {
      update: p().input(upperBodyUpdate).handler(c => {
        if (c.packet.source.env === MpEnv.SERVER) updateUpperBody?.(c.data);
      }),
    },
    interactions: {
      smoke: request().input(z.boolean()).output(z.boolean()).handler(c =>
        c.packet.source.env === MpEnv.SERVER ? (interactionSmoke?.(c.data) ?? false) : false),
      update: p().input(interactionState).handler(c => {
        if (c.packet.source.env === MpEnv.SERVER) interactionUpdate?.(c.data);
      }),
    },
    emotes: {
      update: p()
        .input(emoteState)
        .handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) animations?.update(c.data);
        }),
      close: p().handler(() => animations?.close()),
      select: request()
        .input(emoteSelection)
        .output(z.boolean())
        .handler((c) => animations?.select(c.data) ?? false),
    },
    ui: {
      notify: p().input(resolvedNotificationSchema).handler((c) => {
        if (c.packet.source.env === MpEnv.SERVER) uiHandlers?.notify(c.data);
      }),
      announce: p().input(announcementSchema).handler((c) => {
        if (c.packet.source.env === MpEnv.SERVER) uiHandlers?.announce(c.data);
      }),
      config: p()
        .input(uiConfigSchema)
        .handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) uiHandlers?.config(c.data);
        }),
      menu: {
        open: p().input(menuOpenSchema).handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) uiHandlers?.menuOpen(c.data.token, c.data.def);
        }),
        close: p().input(menuTokenSchema).handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) uiHandlers?.menuClose(c.data.token);
        }),
      },
    },
    /** browser -> client: the generic menu (kept out of `ui`, whose shape the server checks) */
    uiMenu: {
      select: p().input(menuPickSchema).handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) uiHandlers?.menuSelect(c.data.token, c.data.item, c.data.values);
      }),
      change: p().input(menuPickSchema).handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) uiHandlers?.menuChange(c.data.token, c.data.item, c.data.values);
      }),
      close: p().input(menuTokenSchema).handler((c) => {
        if (c.packet.source.env === MpEnv.BROWSER) uiHandlers?.menuClosed(c.data.token);
      }),
    },
    sdk: {
      invoke: request()
        .input(callbackInput)
        .output(callbackPayload)
        .handler((c) => {
          if (!invokeCallback || c.packet.source.env !== MpEnv.SERVER)
            throw new Error('CyberRP: invalid callback source');
          return invokeCallback(c.data);
        }),
    },
    adminTools: {
      aimedDoor: request().output(doorTarget.nullable()).handler(c =>
        c.packet.source.env === MpEnv.BROWSER ? aimedDoor() ?? null : null),
      health: request()
        .input(healthRequest)
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.SERVER &&
            (tools?.health(c.data) ?? false),
        ),
      world: p()
        .input(worldUpdate)
        .handler((c) => {
          if (c.packet.source.env === MpEnv.SERVER) tools?.world(c.data);
        }),
      weather: request()
        .input(weatherRequest)
        .output(weatherResult)
        .handler((c) =>
          c.packet.source.env === MpEnv.SERVER && tools
            ? tools.confirmWeather(c.data)
            : { accepted: false, active: '' },
        ),
      position: request()
        .input(z.number().int().positive())
        .output(positionSchema.nullable())
        .handler((c) =>
          c.packet.source.env === MpEnv.SERVER
            ? (tools?.position(c.data) ?? null)
            : null,
        ),
      vehiclePose: request()
        .input(z.number().int().positive())
        .output(vehiclePose.nullable())
        .handler((c) =>
          c.packet.source.env === MpEnv.SERVER
            ? (tools?.vehiclePose(c.data) ?? null)
            : null,
        ),
      checkVehicles: request()
        .input(vehicleCheck)
        .output(z.boolean())
        .handler((c) => c.packet.source.env === MpEnv.SERVER
          && (tools?.checkVehicles(c.data.list, c.data.from, c.data.characterId) ?? false)),
      stopVehicleCheck: request()
        .output(z.boolean())
        .handler((c) => c.packet.source.env === MpEnv.SERVER && (tools?.stopVehicleCheck() ?? false)),
      spawnLocalVehicle: request()
        .input(localVehicle)
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.SERVER &&
            (tools?.spawnLocalVehicle(c.data) ?? false),
        ),
      sit: request()
        .input(vehicleArrival)
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.SERVER &&
            (tools?.sit(c.data.netId, c.data.mount) ?? false),
        ),
    },
    adminMenu: {
      close: p().handler(() => closeAdmin()),
      tagsSettings: request()
        .input(
          optional(
            z.object({
              enabled: z.boolean(),
              distance: z
                .number()
                .int()
                .min(minTagDistance)
                .max(maxTagDistance),
            }),
          ),
        )
        .output(
          z.object({ enabled: z.boolean(), distance: z.number() }).nullable(),
        )
        .handler((c) =>
          c.data ? (tags?.set(c.data) ?? null) : (tags?.get() ?? null),
        ),
    },
    cyberrp: {
      showLogin: p()
        .input(z.object({ error: optional(z.string()) }))
        .handler((c) => h.showLogin(c.data)),
      showCharacters: p()
        .input(
          z.object({
            characters: z.array(z.record(z.string(), z.unknown())),
            canCreate: z.boolean(),
            hasDraft: z.boolean(),
            allowDeletion: z.boolean(),
            error: optional(z.string()),
          }),
        )
        .handler((c) => h.showCharacters(c.data)),
      showCreation: p()
        .input(
          z.object({
            stepId: z.string(),
            payload: z.record(z.string(), z.unknown()),
          }),
        )
        .handler((c) => h.showCreation(c.data)),
      creationError: p()
        .input(
          z.object({
            key: z.string(),
            fields: optional(z.record(z.string(), z.array(z.string()))),
          }),
        )
        .handler((c) => h.creationError(c.data)),
      draftRestored: p().handler(() => h.draftRestored()),
      spawn: p()
        .input(
          z.object({
            position: zVector3,
            yaw: z.number(),
            bodySex: optional(z.enum(['male', 'female'])),
          }),
        )
        .handler((c) => h.spawn(c.data)),
      teleport: p()
        .input(z.object({ position: zVector3, yaw: optional(z.number()) }))
        .handler((c) => h.teleport(c.data)),
      adminPosition: p()
        .input(z.object({ position: optional(zVector3) }))
        .handler((c) => h.adminPosition(c.data)),
      adminNoclip: p()
        .input(z.boolean())
        .handler((c) => h.adminNoclip(c.data)),
      adminNoclipProtection: p()
        .input(z.boolean())
        .handler((c) => h.adminNoclipProtection(c.data)),
      adminStealthVisibility: p()
        .input(z.array(z.number().int().positive()))
        .handler((c) => h.adminStealthVisibility(c.data)),
      adminFlightState: p()
        .input(z.object({ noclip: z.boolean(), invisible: z.boolean() }))
        .handler((c) => h.adminFlightState(c.data)),
      unstuck: p()
        .input(
          z.object({
            requestId: z.number().int().positive(),
            position: zVector3,
            yaw: z.number(),
          }),
        )
        .handler((c) => h.unstuck(c.data)),
      setLocale: p()
        .input(zLocaleState)
        .handler((c) => h.setLocale(c.data)),
      remember: p()
        .input(z.string())
        .handler((c) => h.remember(c.data)),
      forget: p().handler(() => h.forget()),
      playerLoaded: p()
        .input(
          z.object({
            characterId: z.number(),
            name: z.string(),
            locale: zLocale,
          }),
        )
        .handler((c) => {
          h.playerLoaded(c.data);
          void inventoryMirror.ready();
        }),
      playerDropped: p().handler(() => {
        inventoryMirror.clear();
        h.playerDropped();
      }),
    },
  };
}

export type ClientRouter = ReturnType<typeof buildClientRouter>;

type Same<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type ClientInputs = InferRouterInputs<ClientRouter>['cyberrp'];
type ServerInputs = InferRouterInputs<ServerSideClientRouter>['cyberrp'];
/** Compile-time check: the inputs this client accepts are exactly what the server sends. */
export const clientRouterMatchesServer: Same<ClientInputs, ServerInputs> = true;

export const inventoryRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['inventory'],
  InferRouterInputs<ServerSideClientRouter>['inventory']
> = true;

export const moneyRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['money'],
  InferRouterInputs<ServerSideClientRouter>['money']
> = true;

export const jobsRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['jobs'],
  InferRouterInputs<ServerSideClientRouter>['jobs']
> = true;

export const mapPointsRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['mapPoints'],
  InferRouterInputs<ServerSideClientRouter>['mapPoints']
> = true;

export const holsterRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['holster'],
  InferRouterInputs<ServerSideClientRouter>['holster']
> = true;

export const vehiclesRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['vehicles'],
  InferRouterInputs<ServerSideClientRouter>['vehicles']
> = true;

export const uiRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['ui'],
  InferRouterInputs<ServerSideClientRouter>['ui']
> = true;

export const outfitRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['outfit'],
  InferRouterInputs<ServerSideClientRouter>['outfit']
> = true;

export const interactionsRouterMatchesServer: Same<
  InferRouterInputs<ClientRouter>['interactions'],
  InferRouterInputs<ServerSideClientRouter>['interactions']
> = true;
