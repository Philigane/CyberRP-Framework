import type { VehicleWorld } from '../vehicles/world';
import type { Trunks } from '../vehicles/trunk';
import type { VehicleActions } from '../vehicles/actions';
import type { Button } from '../../../shared/money';
import type { InventoryRpc } from '../inventory/rpc';
import type { JobsRpc } from '../jobs/rpc';
import { defaultVoiceRangeMeters, type VoiceRangeMeters } from '../../../shared/voice-range';
import type { CallbackRequest } from '../../../shared/callbacks';
import type { Locale, Vector3 } from '@cyberrp/sdk/types';
import type { AdminAction, AdminFlightState } from '../admin/commands';
import type { AdminOutcome } from '../../../shared/admin-tools';
import type { CompleteResult, CreationFlow } from '../creation/creation-flow';
import type { AdminBank } from '../admin/bank';
import type { AdminAnnounce } from '../admin/announce';
import type { AdminPlaces } from '../admin/places';
import type { AdminPeople } from '../admin/people';
import type { AdminJobs } from '../admin/jobs';
import type { AdminVehicles } from '../admin/vehicles';
import type { AdminWorld } from '../admin/world';
import type { SessionManager, SessionResult } from '../session/session-manager';

export interface RpcHandlerDeps {
  death?: Pick<import('../death/service').DeathService,'down'|'abandon'|'fallRescue'>;
  doors?: Pick<import('../doors/service').DoorService, 'toggle'>;
  vehicles?: { actions: VehicleActions; destroyedReport: VehicleWorld['destroyedReport']; trunk: Pick<Trunks, 'open' | 'take' | 'put' | 'close'> };
  /** Bank machine button presses (Task 7). */
  pressMachine?(playerId: number, machineId: string, button: Button, seq: number): void;
  inventory?: InventoryRpc;
  /** Organisations: face to face, proposals, panel (lot 6). */
  jobs?: JobsRpc;
  voiceRangeMeters?: VoiceRangeMeters;
  sessions: Pick<
    SessionManager,
    | 'stateOf'
    | 'onClientReady'
    | 'onLoginInput'
    | 'onSelectCharacter'
    | 'onDeleteCharacter'
    | 'onCreateCharacter'
    | 'onCancelCreation'
    | 'onSetLocale'
    | 'onLogout'
  >;
  creation: Pick<CreationFlow, 'complete' | 'back' | 'updateDraft' | 'finish' | 'setBodySex'>;
  recovery: {
    tryResume(p: { id: number; ip: string; nickname: string }): Promise<boolean>;
  };
  getPlayerInfo(mpPlayerId: number): { ip: string; nickname: string };
  confirmUnstuck?(id: number, requestId: number, position: Vector3): Promise<void> | undefined;
  invokeCallback?(id: number, input: CallbackRequest): Promise<string>;
  adminDoors?: ReturnType<typeof import('../admin/doors').createAdminDoors>;
  adminWorld?: AdminWorld;
  adminBank?: AdminBank;
  adminPeople?: AdminPeople;
  adminAnnounce?: AdminAnnounce;
  adminPlaces?: AdminPlaces;
  adminJobs?: AdminJobs;
  adminVehicles?: AdminVehicles;
  adminMenuState?(id: number): AdminFlightState | null;
  executeAdminAction?(id: number, input: AdminAction): AdminOutcome | Promise<AdminOutcome>;
  stopAdminFlight?(id: number): void;
  log: (message: string, error?: unknown) => void;
}

const internal: SessionResult = { ok: false, reason: 'errors.internal' };

/**
 * What each client RPC does, independent of the transport. Client inputs
 * never select while `creating` (only the creation flow does, through
 * `onFinished`), and creation inputs only reach the flow while `creating`.
 */
export function createRpcHandlers(d: RpcHandlerDeps) {
  const inCreation = (id: number) => d.sessions.stateOf(id)?.kind === 'creating';
  const guarded =
    <A extends unknown[]>(what: string, fn: (...a: A) => Promise<SessionResult>) =>
    async (...a: A): Promise<SessionResult> => {
      try {
        return await fn(...a);
      } catch (err) {
        d.log(`CyberRP: rpc ${what} failed`, err);
        return internal;
      }
    };
  const quiet =
    <A extends unknown[]>(what: string, fn: (...a: A) => unknown) =>
    async (...a: A): Promise<void> => {
      try {
        await fn(...a);
      } catch (err) {
        d.log(`CyberRP: rpc ${what} failed`, err);
      }
    };

  return {
    get death() { if (!d.death) throw new Error('CyberRP: death unavailable'); return d.death; },
    get doors() { if (!d.doors) throw new Error('CyberRP: doors unavailable'); return d.doors; },
    get vehicles() { if (!d.vehicles) throw new Error('CyberRP: vehicles unavailable'); return d.vehicles; },
    adminWorld: d.adminWorld,
    adminBank: d.adminBank,
    adminPeople: d.adminPeople,
    adminAnnounce: d.adminAnnounce,
    adminPlaces: d.adminPlaces,
    adminJobs: d.adminJobs,
    adminDoors: d.adminDoors,
    adminVehicles: d.adminVehicles,
    get jobs(): JobsRpc {
      if (!d.jobs) throw new Error('CyberRP: jobs unavailable');
      return d.jobs;
    },
    get inventory(): InventoryRpc {
      if (!d.inventory) throw new Error('CyberRP: inventory unavailable');
      return d.inventory;
    },
    voiceRangeMeters(id: number): VoiceRangeMeters {
      const state = d.sessions.stateOf(id);
      if (!state || !('accountId' in state)) throw new Error('CyberRP: voice range requires login');
      return d.voiceRangeMeters ?? defaultVoiceRangeMeters;
    },
    invokeCallback(id: number, input: CallbackRequest) {
      if (!d.invokeCallback) throw new Error('CyberRP: callback unavailable');
      return d.invokeCallback(id, input);
    },
    pressMachine: quiet('money/press', (id: number, input: { machineId: string; button: Button; seq: number }) =>
      d.pressMachine?.(id, input.machineId, input.button, input.seq)),
    adminMenuState: (id: number) => d.adminMenuState?.(id) ?? null,
    executeAdminAction: (id: number, input: AdminAction) => d.executeAdminAction?.(id, input) ?? { ok: false, reason: 'forbidden' },
    stopAdminFlight: quiet('admin/stopFlight', (id: number) => d.stopAdminFlight?.(id)),
    confirmUnstuck: quiet('admin/confirmUnstuck', (id: number, input: { requestId: number; position: Vector3 }) =>
      d.confirmUnstuck?.(id, input.requestId, input.position)),
    hello: quiet(
      'session/hello',
      async (id: number, input: { token?: string; locale?: Locale }) => {
        d.log(`CyberRP: hello from player ${id} (token: ${input.token ? 'yes' : 'no'})`);
        const info = d.getPlayerInfo(id);
        if (await d.recovery.tryResume({ id, ...info })) return;
        await d.sessions.onClientReady(id, input);
      },
    ),
    authSubmit: guarded('auth/submit', (id: number, input: unknown) =>
      d.sessions.onLoginInput(id, input),
    ),
    selectCharacter: guarded('characters/select', (id: number, characterId: number) =>
      d.sessions.onSelectCharacter(id, characterId),
    ),
    deleteCharacter: guarded(
      'characters/delete',
      (id: number, input: { id: number; typedName: string }) =>
        d.sessions.onDeleteCharacter(id, input.id, input.typedName),
    ),
    createCharacter: guarded('characters/create', (id: number, input: { resume: boolean }) =>
      d.sessions.onCreateCharacter(id, { resume: input.resume }),
    ),
    logout: guarded('session/logout', (id: number) => d.sessions.onLogout(id)),
    cancelCreation: guarded('creation/cancel', (id: number) =>
      d.sessions.onCancelCreation(id),
    ),
    async completeStep(
      id: number,
      input: { stepId: string; data: unknown },
    ): Promise<CompleteResult> {
      if (!inCreation(id)) return { ok: false, errors: {} };
      try {
        return await d.creation.complete(id, input.stepId, input.data);
      } catch (err) {
        d.log('CyberRP: rpc creation/complete failed', err);
        return { ok: false, errors: {} };
      }
    },
    back: quiet('creation/back', (id: number) =>
      inCreation(id) ? d.creation.back(id) : undefined,
    ),
    updateDraft: quiet(
      'creation/updateDraft',
      (id: number, input: { stepId: string; data: unknown }) =>
        inCreation(id) ? d.creation.updateDraft(id, input.stepId, input.data) : undefined,
    ),
    reportBody: quiet(
      'creation/reportBody',
      (id: number, input: { sex: 'male' | 'female' }) =>
        inCreation(id) ? d.creation.setBodySex(id, input.sex) : undefined,
    ),
    finish: quiet('creation/finish', (id: number) =>
      inCreation(id) ? d.creation.finish(id) : undefined,
    ),
    setLocale: quiet('locale/set', (id: number, locale: Locale) =>
      d.sessions.onSetLocale(id, locale),
    ),
  };
}

export type RpcHandlers = ReturnType<typeof createRpcHandlers>;
