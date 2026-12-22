import type { createEyeGlow } from '../eye-glow';
import { EYE_GLOW_ADMIN_OWNER } from '../../../shared/eye-glow';
import { eyeGlowRequest, eyeGlowState } from './eye-glow-schema';
import type { RpcRouter } from '@cybermp/rpc-router/server';
import {
  MpEnv,
  RpcApplyType,
  type RpcServerContext,
} from '@cybermp/rpc-server';
import { z } from 'zod';
import { LOCALE_CODE } from '@cyberrp/sdk/i18n';
import type { ItpSettings } from '../../../shared/itp-settings';
import { adminRefusals } from '../../../shared/admin-tools';
import type { createAdminTools } from '../admin/tools';
import { voiceRangeMetersSchema } from '../config/config';
import type { createInteractionState } from '../interactions';
import type { createUpperBodyRelay } from '../upper-body';
import { interactionPlace, interactionState, upperBodyKind } from './interaction-schema';
import type { createEmoteState } from '../emotes';
import type { createHolsterState } from '../holster';
import {
  actionReplySchema,
  entrySchema,
  mirrorSchema,
  reportSchema,
  resultSchema,
  uiActionSchema,
  viewSchema,
} from '../inventory/schemas';
import {
  actSchema,
  announceSchema,
  answerSchema,
  lookSchema,
  menuSchema,
  orderSchema,
  orgIdSchema,
  panelSchema,
  paySchema,
  replySchema,
} from '../jobs/schemas';
import { pressSchema } from '../money/schemas';
import { actionIdSchema, type ServerActions } from '../ui/keys';
import type { ServerMenus } from '../ui/menus';
import { menuReplySchema } from '../ui/schemas';
import {
  adminPlayer,
  announceAction,
  peopleQuery,
  personView,
  placesAction,
  placesResult,
  bankAction,
  bankResult,
  itpSettingsSchema,
  jobsAction,
  jobsResult,
  positionSchema,
  toolAction,
  vehiclesAction,
  vehiclesResult,
  worldEntityView,
  worldKind,
} from './admin-schemas';
import { callbackInput, callbackPayload } from './callback-schema';
import { emoteSelection, emoteState } from './emote-schema';
import type { RpcHandlers } from './handlers';
import { holsterReport, holsterState } from './holster-schema';
import {
  lockReplySchema,
  optional,
  trunkPutSchema,
  trunkTakeSchema,
  vehiclePlateSchema,
  vehicleResultSchema,
} from './schema';

import { doorRequest, doorResult, adminDoorAction, adminDoorResult } from '../doors/schema';

const zLocale = z.string().regex(LOCALE_CODE);
const zResult = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);
const zStepInput = z.object({ stepId: z.string().max(64), data: z.unknown() });
const zPosition = z.object({ x: z.number(), y: z.number(), z: z.number() });
// biome-ignore format: Preserve the existing adjacent camera integration block.
const adminOutcome = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), reason: z.enum(adminRefusals) }),
]);
const zAdminAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('position') }),
  z.object({ action: z.literal('noclip') }),
  z.object({ action: z.literal('stealth') }),
  z.object({ action: z.literal('teleport'), position: zPosition }),
  z.object({ action: z.literal('unstuck'), playerId: optional(z.number().int().positive()) }),
  z.object({ action: z.literal('kick'), playerId: z.number().int().positive(), reason: z.string().min(1).max(160) }),
  z.object({ action: z.literal('ban'), accountId: z.number().int().positive(), reason: z.string().min(1).max(160) }),
  z.object({ action: z.literal('unban'), accountId: z.number().int().positive() }),
]);

/** ITP settings for admins with worldServer (null / false for anyone else). */
export interface AdminItpSettings {
  get(id: number): ItpSettings | null;
  set(id: number, settings: ItpSettings): Promise<boolean>;
  thirdPerson(id: number): boolean | null;
  setThirdPerson(id: number, enabled: boolean): Promise<boolean>;
}

/** The procedures the cyberrp client calls; every handler lives in handlers.ts. */
export function buildRouter(
  r: RpcRouter<RpcServerContext>,
  h: RpcHandlers,
  tools?: ReturnType<typeof createAdminTools>,
  emotes?: ReturnType<typeof createEmoteState>,
  thirdPersonAllowed?: () => boolean,
  itp?: AdminItpSettings,
  holster?: ReturnType<typeof createHolsterState>,
  keys?: ServerActions,
  uiMenus?: Pick<ServerMenus, 'result'>,
  eyeGlow?: ReturnType<typeof createEyeGlow>,
  interactions?: ReturnType<typeof createInteractionState>,
  upperBody?: ReturnType<typeof createUpperBodyRelay>,
) {
  const p = () =>
    r.procedure.method(RpcApplyType.REGISTER).validate({ input: true });
  const browserOnly = (
    c: { packet: { source: { env: unknown } } },
    what: string,
  ): true => {
    if (c.packet.source.env !== MpEnv.BROWSER)
      throw new Error(`CyberRP: invalid jobs ${what} source`);
    return true;
  };
  return {
    keys: {
      press: p()
        .input(z.object({ id: actionIdSchema }))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: [keys] invalid press source');
          keys?.press(c.player.id, c.data.id);
        }),
      release: p()
        .input(z.object({ id: actionIdSchema }))
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: [keys] invalid release source');
          keys?.release(c.player.id, c.data.id);
        }),
    },
    death: {
      down: p().handler(c=>{
        if(c.packet.source.env!==MpEnv.CLIENT) throw new Error('CyberRP: invalid death source');
        h.death.down(c.player.id);
      }),
      abandon: p().handler(c=>{
        if(c.packet.source.env!==MpEnv.CLIENT) throw new Error('CyberRP: invalid death source');
        void h.death.abandon(c.player.id);
      }),
      fallRescue: p().handler(c=>{
        if(c.packet.source.env!==MpEnv.CLIENT) throw new Error('CyberRP: invalid death source');
        h.death.fallRescue(c.player.id);
      }),
    },
    doors: {
      toggle: p().input(doorRequest).output(doorResult).handler(c => {
        if (c.packet.source.env !== MpEnv.CLIENT) throw new Error('CyberRP: invalid door source');
        return h.doors.toggle(c.player.id, c.data.hash);
      }),
    },
    vehicles: {
      toggleLock: p()
        .output(lockReplySchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid vehicle lock source');
          return h.vehicles.actions.toggleLock(c.player.id);
        }),
      trunkAt: p()
        .output(vehiclePlateSchema.nullable())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid vehicle trunk source');
          return h.vehicles.actions.trunkAt(c.player.id);
        }),
      destroyedReport: p()
        .input(z.number().int().nonnegative())
        .output(vehicleResultSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid vehicle destruction source');
          return h.vehicles.destroyedReport(c.player.id, c.data);
        }),
      trunk: {
        open: p()
          .input(vehiclePlateSchema)
          .output(
            vehicleResultSchema.and(
              z.object({
                view: optional(
                  z.object({
                    plate: vehiclePlateSchema,
                    label: z.string(),
                    weight: z.number().nonnegative(),
                    capacity: z.number().nonnegative(),
                    items: z.array(entrySchema),
                    inventory: viewSchema,
                  }),
                ),
              }),
            ),
          )
          .handler((c) => {
            if (c.packet.source.env !== MpEnv.BROWSER)
              throw new Error('CyberRP: invalid trunk open source');
            return h.vehicles.trunk.open(c.player.id, c.data);
          }),
        take: p()
          .input(trunkTakeSchema)
          .output(vehicleResultSchema)
          .handler((c) => {
            if (c.packet.source.env !== MpEnv.BROWSER)
              throw new Error('CyberRP: invalid trunk take source');
            return h.vehicles.trunk.take(
              c.player.id,
              c.data.plate,
              c.data.itemRowId,
              c.data.n,
            );
          }),
        put: p()
          .input(trunkPutSchema)
          .output(vehicleResultSchema)
          .handler((c) => {
            if (c.packet.source.env !== MpEnv.BROWSER)
              throw new Error('CyberRP: invalid trunk put source');
            return h.vehicles.trunk.put(
              c.player.id,
              c.data.plate,
              c.data.entryId,
              c.data.n,
            );
          }),
        close: p().handler((c) => {
          if (c.packet.source.env !== MpEnv.BROWSER)
            throw new Error('CyberRP: invalid trunk close source');
          h.vehicles.trunk.close(c.player.id);
        }),
      },
    },
    inventory: {
      report: p()
        .input(reportSchema)
        .output(resultSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid inventory report source');
          return h.inventory.report(c.player.id, c.data);
        }),
      ready: p()
        .output(mirrorSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid inventory ready source');
          return h.inventory.ready(c.player.id);
        }),
      view: p()
        .output(viewSchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.BROWSER)
            throw new Error('CyberRP: invalid inventory view source');
          return h.inventory.view(c.player.id);
        }),
      action: p()
        .input(uiActionSchema)
        .output(actionReplySchema)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.BROWSER)
            throw new Error('CyberRP: invalid inventory action source');
          return h.inventory.action(c.player.id, c.data);
        }),
      close: p().handler((c) => {
        if (c.packet.source.env !== MpEnv.BROWSER)
          throw new Error('CyberRP: invalid inventory close source');
        h.inventory.close(c.player.id);
      }),
    },
    jobs: {
      menu: p()
        .input(lookSchema)
        .output(menuSchema.nullable())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid jobs menu source');
          return h.jobs.menu(c.player.id, c.data);
        }),
      act: p()
        .input(actSchema)
        .output(replySchema)
        .handler(
          (c) => browserOnly(c, 'act') && h.jobs.act(c.player.id, c.data),
        ),
      answer: p()
        .input(answerSchema)
        .output(replySchema)
        .handler(
          (c) => browserOnly(c, 'answer') && h.jobs.answer(c.player.id, c.data),
        ),
      panel: p()
        .output(panelSchema)
        .handler((c) => browserOnly(c, 'panel') && h.jobs.panel(c.player.id)),
      order: p()
        .input(orderSchema)
        .output(replySchema)
        .handler(
          (c) => browserOnly(c, 'order') && h.jobs.order(c.player.id, c.data),
        ),
      leave: p()
        .input(orgIdSchema)
        .output(replySchema)
        .handler(
          (c) => browserOnly(c, 'leave') && h.jobs.leave(c.player.id, c.data),
        ),
      announce: p()
        .input(announceSchema)
        .output(replySchema)
        .handler(
          (c) =>
            browserOnly(c, 'announce') && h.jobs.announce(c.player.id, c.data),
        ),
      pay: p()
        .input(paySchema)
        .output(replySchema)
        .handler(
          (c) => browserOnly(c, 'pay') && h.jobs.pay(c.player.id, c.data),
        ),
    },
    money: {
      press: p()
        .input(pressSchema)
        .output(z.void())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid money press source');
          return h.pressMachine(c.player.id, c.data);
        }),
    },
    voice: {
      meters: p()
        .output(voiceRangeMetersSchema)
        .validate({ input: true, output: true })
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid voice range source');
          return h.voiceRangeMeters(c.player.id);
        }),
    },
    thirdPerson: {
      get: p()
        .output(z.boolean())
        .handler(
          (c) =>
            c.packet.source.env === MpEnv.CLIENT &&
            (thirdPersonAllowed?.() ?? false),
        ),
    },
    /** lot 9: how a server menu ended on the client */
    ui: {
      menu: {
        result: p().input(menuReplySchema).handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT) throw new Error('CyberRP: invalid menu result source');
          uiMenus?.result(c.player.id, c.data.token, c.data.result);
        }),
      },
    },
    eyeGlow: {
      set: p().input(eyeGlowRequest).output(z.boolean()).handler(c => {
        if (c.packet.source.env !== MpEnv.CLIENT || c.data.owner.toLowerCase() === EYE_GLOW_ADMIN_OWNER) return false;
        return eyeGlow?.set(c.player.id, c.data.owner, c.data.on) ?? false;
      }),
      list: p().output(z.array(eyeGlowState)).handler(c =>
        c.packet.source.env === MpEnv.CLIENT ? eyeGlow?.list(c.player.id) ?? [] : []),
    },
    holster: {
      set: p()
        .input(holsterReport)
        .output(z.boolean())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT || !holster) return false;
          if (
            c.data.weapons.length &&
            !h.inventory.acceptsHolster(
              c.player.id,
              c.data.weapons.map((w) => w.record),
            )
          )
            return false;
          return holster.set(c.player.id, c.data);
        }),
      list: p()
        .output(z.array(holsterState))
        .handler((c) =>
          c.packet.source.env === MpEnv.CLIENT
            ? (holster?.list(c.player.id) ?? [])
            : [],
        ),
    },
    outfit: {
      finish: p().input(z.string().length(32)).output(resultSchema).handler(c => {
        if (c.packet.source.env !== MpEnv.CLIENT) throw new Error('Invalid outfit source');
        return h.inventory.outfits.finish(c.player.id, c.data);
      }),
      cancel: p().input(z.string().length(32)).output(z.boolean()).handler(c =>
        c.packet.source.env === MpEnv.CLIENT && h.inventory.outfits.cancel(c.player.id, c.data)),
    },
    upperBody: {
      play: p().input(upperBodyKind).output(z.boolean()).handler(c =>
        c.packet.source.env === MpEnv.CLIENT && (upperBody?.play(c.player.id, c.data, (id, time) => h.inventory.outfits.claimRelay(id, time)) ?? false)),
    },
    interactions: {
      set: p()
        .input(interactionPlace.nullable())
        .output(z.boolean())
        .handler((c) => c.packet.source.env === MpEnv.CLIENT
          ? (interactions?.set(c.player.id, c.data) ?? false) : false),
      smokeStop: p()
        .output(z.boolean())
        .handler((c) => c.packet.source.env === MpEnv.CLIENT
          ? (interactions?.smokeStop(c.player.id) ?? false) : false),
      list: p()
        .output(z.array(interactionState))
        .handler((c) => c.packet.source.env === MpEnv.CLIENT
          ? (interactions?.list(c.player.id) ?? []) : []),
    },
    emotes: {
      set: p()
        .input(emoteSelection)
        .output(z.boolean())
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT || !emotes) return false;
          const selection = c.data;
          return selection && typeof selection === 'object'
            ? emotes.set(c.player.id, selection.emote, selection.loop)
            : emotes.set(c.player.id, selection);
        }),
      list: p()
        .output(z.array(emoteState))
        .handler((c) => emotes?.list(c.player.id) ?? []),
    },
    admin: {
      menuState: p()
        .output(
          z.object({ noclip: z.boolean(), invisible: z.boolean(), issues: z.array(z.string()).optional() }).nullable(),
        )
        .handler((c) => h.adminMenuState(c.player.id)),
      execute: p()
        .input(zAdminAction)
        .output(adminOutcome)
        .handler((c) => h.executeAdminAction(c.player.id, c.data)),
      stopFlight: p().handler((c) => h.stopAdminFlight(c.player.id)),
      confirmUnstuck: p()
        .input(
          z.object({
            requestId: z.number().int().positive(),
            position: zPosition,
          }),
        )
        .handler((c) => h.confirmUnstuck(c.player.id, c.data)),
    },
    sdk: {
      invoke: p()
        .input(callbackInput)
        .output(callbackPayload)
        .handler((c) => {
          if (c.packet.source.env !== MpEnv.CLIENT)
            throw new Error('CyberRP: invalid callback source');
          return h.invokeCallback(c.player.id, c.data);
        }),
    },
    adminTools: {
      tagPositions: p()
        .output(
          z
            .array(
              z.object({
                id: z.number().int().positive(),
                position: positionSchema.nullable(),
              }),
            )
            .nullable(),
        )
        .handler((c) => tools?.tagPositions(c.player.id) ?? null),
      players: p()
        .output(z.array(adminPlayer).nullable())
        .handler((c) => tools?.players(c.player.id) ?? null),
      people: p()
        .input(peopleQuery)
        .output(z.array(personView).nullable())
        .handler((c) => h.adminPeople?.find(c.player.id, c.data) ?? null),
      announce: p()
        .input(announceAction)
        .output(adminOutcome)
        .handler((c) => h.adminAnnounce?.announce(c.player.id, c.data) ?? { ok: false, reason: 'forbidden' }),
      places: p()
        .input(placesAction)
        .output(placesResult)
        .handler((c) => h.adminPlaces?.places(c.player.id, c.data) ?? { ok: false, reason: 'forbidden' }),
      execute: p()
        .input(toolAction)
        .output(adminOutcome)
        .handler((c) => tools?.execute(c.player.id, c.data) ?? { ok: false, reason: 'forbidden' }),
      bank: p()
        .input(bankAction)
        .output(bankResult)
        .handler(
          (c) =>
            h.adminBank?.execute(c.player.id, c.data) ?? {
              ok: false,
              reason: 'forbidden',
            },
        ),
      jobs: p()
        .input(jobsAction)
        .output(jobsResult)
        .handler(
          (c) =>
            h.adminJobs?.execute(c.player.id, c.data) ?? {
              ok: false,
              reason: 'forbidden',
            },
        ),
      vehicles: p()
        .input(vehiclesAction)
        .output(vehiclesResult)
        .handler(
          (c) =>
            h.adminVehicles?.execute(c.player.id, c.data) ?? {
              ok: false,
              reason: 'forbidden',
            },
        ),
      doors: p().input(adminDoorAction).output(adminDoorResult)
        .handler(c => h.adminDoors?.execute(c.player.id,c.data) ?? {ok:false}),
      worldEntities: p()
        .input(z.object({ radius: z.number().positive().max(200) }))
        .output(z.array(worldEntityView).nullable())
        .handler((c) => h.adminWorld?.list(c.player.id, c.data.radius) ?? null),
      removeWorldEntity: p()
        .input(z.number().int().positive())
        .output(z.boolean())
        .handler((c) => h.adminWorld?.remove(c.player.id, c.data) ?? false),
      removeWorldEntitiesNear: p()
        .input(
          z.object({
            radius: z.number().positive().max(200),
            kinds: z.array(worldKind).min(1),
          }),
        )
        .output(z.number().int().nullable())
        .handler(
          (c) =>
            h.adminWorld?.removeNear(
              c.player.id,
              c.data.radius,
              c.data.kinds,
            ) ?? null,
        ),
      itpSettings: p()
        .output(itpSettingsSchema.nullable())
        .handler((c) => itp?.get(c.player.id) ?? null),
      setItpSettings: p()
        .input(itpSettingsSchema)
        .output(z.boolean())
        .handler((c) => itp?.set(c.player.id, c.data) ?? false),
      itpThirdPerson: p()
        .output(z.boolean().nullable())
        .handler((c) => itp?.thirdPerson(c.player.id) ?? null),
      setItpThirdPerson: p()
        .input(z.boolean())
        .output(z.boolean())
        .handler((c) => itp?.setThirdPerson(c.player.id, c.data) ?? false),
    },
    session: {
      hello: p()
        .input(
          z.object({
            token: optional(z.string().max(512)),
            locale: optional(zLocale),
          }),
        )
        .handler((c) => h.hello(c.player.id, c.data)),
      /** from the character list: revokes the remember tokens, back to the login */
      logout: p()
        .output(zResult)
        .handler((c) => h.logout(c.player.id)),
    },
    auth: {
      submit: p()
        .input(z.unknown())
        .output(zResult)
        .handler((c) => h.authSubmit(c.player.id, c.data)),
    },
    characters: {
      select: p()
        .input(z.number().int())
        .output(zResult)
        .handler((c) => h.selectCharacter(c.player.id, c.data)),
      delete: p()
        .input(
          z.object({ id: z.number().int(), typedName: z.string().max(64) }),
        )
        .output(zResult)
        .handler((c) => h.deleteCharacter(c.player.id, c.data)),
      create: p()
        .input(z.object({ resume: z.boolean() }))
        .output(zResult)
        .handler((c) => h.createCharacter(c.player.id, c.data)),
    },
    creation: {
      complete: p()
        .input(zStepInput)
        .output(
          z.union([
            z.object({ ok: z.literal(true) }),
            z.object({
              ok: z.literal(false),
              errors: z.record(z.string(), z.string()),
            }),
          ]),
        )
        .handler((c) => h.completeStep(c.player.id, c.data)),
      back: p().handler((c) => h.back(c.player.id)),
      updateDraft: p()
        .input(zStepInput)
        .handler((c) => h.updateDraft(c.player.id, c.data)),
      /** the client read the sex of V's body (locks the Identity choice) */
      reportBody: p()
        .input(z.object({ sex: z.enum(['male', 'female']) }))
        .handler((c) => h.reportBody(c.player.id, c.data)),
      finish: p().handler((c) => h.finish(c.player.id)),
      /** back to the character list (draft kept) */
      cancel: p()
        .output(zResult)
        .handler((c) => h.cancelCreation(c.player.id)),
    },
    locale: {
      set: p()
        .input(zLocale)
        .handler((c) => h.setLocale(c.player.id, c.data)),
    },
  };
}

export type ServerRouter = ReturnType<typeof buildRouter>;
