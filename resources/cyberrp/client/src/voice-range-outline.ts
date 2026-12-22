import type { MpClient } from '@cybermp/client-types';
import { EFocusForcedHighlightType, EFocusOutlineType, EPriority } from '@cybermp/client-types/enums';
import type { entEntity, FocusForcedHighlightData, gameItemObject, gameObject } from '@cybermp/client-types/game';

export const OUTLINE_SOURCE = 'CyberRP voice range';

type Center = { x: number; y: number; z: number };
type Target = { entity: entEntity; distance: number; data?: FocusForcedHighlightData };
export type VoiceRangeOutline = {
  start(center: Center, radius: number): void;
  reach(distance: number): void;
  clear(): void;
};

/** Characters, vehicles, and items that lie in the world (not one held in a hand). */
function isTarget(entity: entEntity): boolean {
  if (!entity.IsA('gameObject')) return false;
  if (entity.IsA('gamePuppet') || entity.IsA('vehicleBaseObject') || entity.IsA('gameItemDropObject')) return true;
  return entity.IsA('gameItemObject') && (entity as gameItemObject).IsConnectedWithDrop() === true;
}

/**
 * Red forced outline on what lies inside the F11 range. The entity list is read and
 * sorted once per press; reach(distance) lights the targets up to that distance.
 */
export function createVoiceRangeOutline(
  mp: MpClient,
  log: (message: string, error?: unknown) => void,
): VoiceRangeOutline {
  const logged = new Set<string>();
  const fail = (kind: string, error: unknown) => {
    if (logged.has(kind)) return;
    logged.add(kind);
    log(`CyberRP: voice range outline: ${kind}`, error);
  };
  let targets: Target[] = [];
  let next = 0;

  function send(target: Target, apply: boolean) {
    const event = new mp.game.ForceVisionApperanceEvent();
    event.forcedHighlight = target.data!;
    event.apply = apply;
    target.entity.QueueEvent(event);
  }

  function clear() {
    for (const target of targets.slice(0, next)) {
      if (!target.data) continue;
      try { send(target, false); } catch (error) { fail('outline removal failed', error); }
    }
    targets = [];
    next = 0;
  }

  function start(center: Center, radius: number) {
    clear();
    let list: entEntity[];
    const skip: unknown[] = [];
    try {
      list = mp.game.ScriptGameInstance.GetEntityList() ?? [];
      const player = mp.game.GetPlayer();
      if (player) {
        skip.push(player.GetEntityID().hash);
        try {
          const vehicle = mp.game.GetMountedVehicle(player as unknown as gameObject);
          if (vehicle) skip.push(vehicle.GetEntityID().hash);
        } catch { /* no mounted vehicle info: skip nothing more */ }
      }
    } catch (error) {
      fail('entity list unavailable', error);
      return;
    }
    const found: Target[] = [];
    for (const entity of list) {
      try {
        if (!entity) continue;
        // Cheap range test first: the class checks are bridge calls too.
        const p = entity.GetWorldPosition();
        const distance = Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z);
        if (!Number.isFinite(distance) || distance > radius) continue;
        if (!isTarget(entity)) continue;
        if (skip.length && skip.includes(entity.GetEntityID().hash)) continue;
        found.push({ entity, distance });
      } catch (error) {
        fail('entity skipped', error);
      }
    }
    targets = found.sort((a, b) => a.distance - b.distance);
  }

  function reach(distance: number) {
    while (next < targets.length && targets[next]!.distance <= distance) {
      const target = targets[next++]!;
      try {
        const data = new mp.game.FocusForcedHighlightData();
        data.outlineType = EFocusOutlineType.HOSTILE;
        data.highlightType = EFocusForcedHighlightType.HOSTILE;
        data.priority = EPriority.High;
        data.isRevealed = true;
        data.sourceName = OUTLINE_SOURCE;
        data.sourceID = target.entity.GetEntityID();
        target.data = data;
        send(target, true);
      } catch (error) {
        target.data = undefined;
        fail('outline failed', error);
      }
    }
  }

  return { start, reach, clear };
}
