import {needsSettings,needsStarve,needsState} from '../needs/schema';
import {deathSettings,deathState,wakeRequest,deathResume} from '../death/schema';
import { doorSync } from '../doors/schema';
import { eyeGlowState } from './eye-glow-schema';
import { createRouterClient } from '@cybermp/rpc-router/client';
import { contract } from '@cybermp/rpc-router/server';
import { MpEnv, RpcApplyType } from '@cybermp/rpc-server';
import type { MpPlayer } from '@cybermp/server-types';
import { z } from 'zod';
import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import { groundPileSchema, mirrorSchema } from '../inventory/schemas';
import { proposalSchema } from '../jobs/schemas';
import { MAX_MAP_POINTS, mapPointSchema } from '../map/points';
import { machineFeedItemSchema } from '../money/schemas';
import { actionDeclSchema } from '../ui/keys';
import {
  menuOpenSchema,
  menuTokenSchema,
  resolvedNotificationSchema,
  uiConfigSchema,
} from '../ui/schemas';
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
} from './admin-schemas';
import { callbackInput, callbackPayload } from './callback-schema';
import { interactionState, upperBodyUpdate } from './interaction-schema';
import { emoteState } from './emote-schema';
import { holsterState } from './holster-schema';
import { rpc } from './rpc';
import { optional, vehiclesStateSchema } from './schema';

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
 * What the server triggers on the cyberrp client script. The client side
 * implements this tree (Task 13); it is declared here so the server can
 * type its triggers before the client router exists.
 */
export const clientContract = {
  keys: {
    serverActions: contract.input(z.array(actionDeclSchema)).build(),
    config: contract
      .input(
        z.object({
          defaults: z.record(z.string(), z.string().nullable()),
          maxQuickEmotes: z.number(),
        }),
      )
      .build(),
  },
  needs: {
    settings: contract.input(needsSettings).build(),
    state: contract.input(needsState).build(),
    starve: contract.input(needsStarve).build(),
  },
  death: {
    resume: contract.input(deathResume).build(),
    settings: contract.input(deathSettings).build(),
    state: contract.input(deathState).build(),
    wake: contract.method(RpcApplyType.REGISTER).input(wakeRequest).output(z.boolean()).build(),
  },
  doors: { sync: contract.input(doorSync).build() },
  vehicles: {
    state: contract.input(vehiclesStateSchema).build(),
    locate: contract
      .input(z.object({ x: z.number(), y: z.number(), z: z.number() }))
      .build(),
  },
  inventory: {
    mirror: contract.input(mirrorSchema).build(),
    use: contract.input(z.string().min(1).max(256)).build(),
    bags: contract.input(z.array(groundPileSchema).max(256)).build(),
  },
  jobs: {
    proposal: contract.input(proposalSchema.nullable()).build(),
  },
  money: {
    machines: contract.input(z.array(machineFeedItemSchema).max(128)).build(),
  },
  mapPoints: {
    /** the full list of resource map points; the client registers them as native pins */
    set: contract.input(z.array(mapPointSchema).max(MAX_MAP_POINTS)).build(),
  },
  thirdPerson: {
    permission: contract.input(z.boolean()).build(),
  },
  eyeGlow: { update: contract.input(eyeGlowState).build() },
  holster: { update: contract.input(holsterState).build() },
  outfit: { start: contract.input(z.object({ token: z.string(), ms: z.number() })).build() },
  upperBody: { update: contract.input(upperBodyUpdate).build() },
  interactions: {
    update: contract.input(interactionState).build(),
    smoke: contract.method(RpcApplyType.REGISTER).input(z.boolean()).output(z.boolean()).build(),
  },
  emotes: {
    update: contract.input(emoteState).build(),
  },
  /** lot 9: notifications, help and menus drawn by the core page */
  ui: {
    notify: contract.input(resolvedNotificationSchema).build(),
    announce: contract.input(announcementSchema).build(),
    config: contract.input(uiConfigSchema).build(),
    menu: {
      open: contract.input(menuOpenSchema).build(),
      close: contract.input(menuTokenSchema).build(),
    },
  },
  sdk: {
    /** not `call`: the router client proxy keeps `call` and `trigger` for itself */
    invoke: contract
      .method(RpcApplyType.REGISTER)
      .input(callbackInput)
      .output(callbackPayload)
      .build(),
  },
  adminTools: {
    health: contract
      .method(RpcApplyType.REGISTER)
      .input(healthRequest)
      .output(z.boolean())
      .build(),
    world: contract.input(worldUpdate).build(),
    weather: contract
      .method(RpcApplyType.REGISTER)
      .input(weatherRequest)
      .output(weatherResult)
      .build(),
    position: contract
      .method(RpcApplyType.REGISTER)
      .input(z.number().int().positive())
      .output(positionSchema.nullable())
      .build(),
    vehiclePose: contract
      .method(RpcApplyType.REGISTER)
      .input(z.number().int().positive())
      .output(vehiclePose.nullable())
      .build(),
    checkVehicles: contract
      .method(RpcApplyType.REGISTER)
      .input(vehicleCheck)
      .output(z.boolean())
      .build(),
    stopVehicleCheck: contract
      .method(RpcApplyType.REGISTER)
      .output(z.boolean())
      .build(),
    spawnLocalVehicle: contract
      .method(RpcApplyType.REGISTER)
      .input(localVehicle)
      .output(z.boolean())
      .build(),
    sit: contract
      .method(RpcApplyType.REGISTER)
      .input(vehicleArrival)
      .output(z.boolean())
      .build(),
  },
  cyberrp: {
    /** `error` is an i18n key */
    showLogin: contract
      .input(z.object({ error: optional(z.string()) }))
      .build(),
    showCharacters: contract
      .input(
        z.object({
          characters: z.array(z.record(z.string(), z.unknown())),
          canCreate: z.boolean(),
          hasDraft: z.boolean(),
          allowDeletion: z.boolean(),
          error: optional(z.string()),
        }),
      )
      .build(),
    showCreation: contract
      .input(
        z.object({
          stepId: z.string(),
          payload: z.record(z.string(), z.unknown()),
        }),
      )
      .build(),
    /** `key` is an i18n key; `fields` are the messages per invalid field */
    creationError: contract
      .input(
        z.object({
          key: z.string(),
          fields: optional(z.record(z.string(), z.array(z.string()))),
        }),
      )
      .build(),
    draftRestored: contract.build(),
    spawn: contract
      .input(
        z.object({
          position: zVector3,
          yaw: z.number(),
          bodySex: optional(z.enum(['male', 'female'])),
        }),
      )
      .build(),
    teleport: contract
      .input(z.object({ position: zVector3, yaw: optional(z.number()) }))
      .build(),
    adminPosition: contract
      .input(z.object({ position: optional(zVector3) }))
      .build(),
    adminNoclip: contract.input(z.boolean()).build(),
    adminNoclipProtection: contract.input(z.boolean()).build(),
    adminStealthVisibility: contract
      .input(z.array(z.number().int().positive()))
      .build(),
    adminFlightState: contract
      .input(z.object({ noclip: z.boolean(), invisible: z.boolean() }))
      .build(),
    unstuck: contract
      .input(
        z.object({
          requestId: z.number().int().positive(),
          position: zVector3,
          yaw: z.number(),
        }),
      )
      .build(),
    setLocale: contract.input(zLocaleState).build(),
    /** stores the remember token in mp.localStorage */
    remember: contract.input(z.string()).build(),
    forget: contract.build(),
    playerLoaded: contract
      .input(
        z.object({
          characterId: z.number(),
          name: z.string(),
          locale: zLocale,
        }),
      )
      .build(),
    /** the local player left play (character dropped); the client SDK emits playerDropped */
    playerDropped: contract.build(),
  },
};

export type ClientRouter = typeof clientContract;

export const client = createRouterClient<
  ClientRouter,
  MpEnv.SERVER,
  MpEnv.CLIENT,
  MpPlayer | number
>({ rpc, targetEnv: MpEnv.CLIENT });
