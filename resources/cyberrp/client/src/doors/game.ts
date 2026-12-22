// ActionQuestForceOFF is declared on ScriptableDeviceComponentPS. OFF and DISABLED both count as inactive.
import type {
  Door as NativeDoor,
  entEntity,
  entEntityID,
  gameObject,
  redEvent,
} from '@cybermp/client-types/game';
import type { DoorState } from '../../../shared/doors';
import { mp } from '../mp';
import type { Observed } from './sync';

export type DoorHandle = NativeDoor;

function asDoor(entity?: entEntity): DoorHandle | undefined {
  if (!entity?.IsA('Door')) return;
  const d = entity as NativeDoor;
  const ps = d.GetDevicePS();
  if (ps?.IsA('DoorControllerPS') && !ps.isLiftDoor) return d;
}

function exactHash(id: entEntityID) {
  const raw: unknown = id.hash;
  const hash =
    typeof raw === 'bigint'
      ? String(BigInt.asUintN(64, raw))
      : typeof raw === 'string'
        ? raw
        : mp.game.entEntityID.ToDebugStringDecimal(id);
  return /^\d{1,20}$/.test(hash) ? hash : undefined;
}

export function findDoor(hash: string): DoorHandle | undefined {
  const id = Object.assign(new mp.game.entEntityID(), { hash: BigInt(hash) }) as entEntityID;
  const d = asDoor(mp.game.ScriptGameInstance.FindEntityByID(id));
  return d && exactHash(d.GetEntityID()) === hash ? d : undefined;
}

export function aimedDoor() {
  try {
    const player = mp.game.GetPlayer() as unknown as gameObject;
    const targeting = mp.game.ScriptGameInstance.GetTargetingSystem();
    const d =
      asDoor(targeting.GetLookAtObject(player, true)) ??
      asDoor(targeting.GetLookAtComponent(player, true)?.GetEntity());
    if (!d) return;
    const hash = exactHash(d.GetEntityID());
    const { x, y, z } = d.GetWorldPosition();
    if (hash) return { hash, position: { x, y, z } };
  } catch {
    return;
  } // Streaming can invalidate a target between reads.
}

export function readState(h: DoorHandle): Observed | undefined {
  const ps = h.GetDevicePS();
  if (!ps) return;
  const locked = ps.IsLocked(),
    on = ps.IsON(),
    authOn = ps.IsAuthorizationModuleOn();
  if ([locked, on, authOn].some((v) => typeof v !== 'boolean')) return;
  return { locked, on, authOn, open: ps.IsOpen() || h.isVisuallyOpened === true };
}

export function apply(h: DoorHandle, state: DoorState): string[] {
  const s = readState(h);
  if (!s) return [];
  const ps = h.GetDevicePS();
  const sent: string[] = [];
  function queue(name: string, action: redEvent) {
    ps.GetPersistencySystem().QueuePSEvent(ps.GetID(), ps.GetClassName(), action);
    sent.push(name);
  }
  if (state === 'closed') {
    if (s.open) queue('ActionQuestForceClose', ps.ActionQuestForceClose());
    if (!s.locked) queue('ActionQuestForceLock', ps.ActionQuestForceLock());
    if (!s.authOn) queue('ActionQuestForceAuthorizationEnabled', ps.ActionQuestForceAuthorizationEnabled());
    if (s.on) queue('ActionQuestForceOFF', ps.ActionQuestForceOFF());
  } else {
    if (s.authOn) queue('ActionQuestForceAuthorizationDisabled', ps.ActionQuestForceAuthorizationDisabled());
    if (!s.on) queue('ActionQuestForceON', ps.ActionQuestForceON());
    if (s.locked) queue('ActionQuestForceUnlock', ps.ActionQuestForceUnlock());
  }
  return sent;
}
