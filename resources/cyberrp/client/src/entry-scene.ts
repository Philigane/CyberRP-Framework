import { hudOptions } from './needs/model';
import type { MpClient } from '@cybermp/client-types';
import { InGameConfigVarType } from '@cybermp/client-types/enums';
import type { ConfigVarBool, entEntity, gameCameraComponent } from '@cybermp/client-types/game';

import { defaultHoloMapSettings, type HoloMapSettings } from '../../shared/holo-map';

// The scene logic below is copied from the freeroam EntryService (not imported).

export const CAMERA_SKIN = 'base\\entities\\cameras\\simple_free_camera.ent';
const CAMERA_POSITION: [number, number, number] = [-1417.2535, 1247.6887, 34.843918];
const CAMERA_ORIENTATION: [number, number, number, number] = [0, 0, -0.98321944, 0.18242696];
const CAMERA_LOCAL_ORIENTATION: [number, number, number, number] = [
  -0.072726674, 0.26657978, -0.9271797, 0.25295055,
];
const CAMERA_SPAWN_TIMEOUT_MS = 5000;
const CAMERA_POLL_MS = 100;

const ENTRY_STATUS_EFFECTS = [
  'BaseStatusEffect.Invulnerable',
  'GameplayRestriction.NoZooming',
  'GameplayRestriction.NoMovement',
  'GameplayRestriction.NoWeapons',
  'GameplayRestriction.NoCombat',
] as const;

const HUD_PATH = '/interface/hud';
/** What the HUD looks like in gameplay (same values as freeroam's GHudService). */
const DEFAULT_HUD_OPTIONS: Record<string, boolean> = {
  npc_healthbar: false,
  ammo_counter: true,
  hud_markers: true,
  action_buttons: false,
  activity_log: true,
  crosshairs: true,
  quest_tracker: false,
  object_markers: true,
  npc_names: true,
  wanted_level: true,
  npc_nameplates: true,
  crouch_indicator: false,
  minimap: true,
  healthbar: true,
  stamina_oxygen: true,
  input_hints: false,
  vehicle_hud: true,
};

/**
 * The fixed camera and the restrictions that frame the player while they log
 * in, pick a character or create one: invisible HUD, no movement, no
 * damage. Active from `activate()` until `deactivate()` (the spawn), and
 * tolerant of both being called before the game finished loading.
 */
export function createEntryScene(
  mp: MpClient,
  log: (message: string, error?: unknown) => void = () => {},
  /** read when the HUD options are applied, so a meta that arrives after the start still counts */
  settings: () => HoloMapSettings = () => defaultHoloMapSettings,
) {
  let wanted = false;
  let gameLoaded = false;
  let applied = false;
  let cameraHash: number | undefined;
  /** bumped on every change of `wanted`, so a late camera knows it is obsolete */
  let generation = 0;

  const vec3 = (x: number, y: number, z: number) =>
    Object.assign(new mp.game.Vector3(), { x, y, z });
  const quat = (i: number, j: number, k: number, r: number) =>
    Object.assign(new mp.game.Quaternion(), { i, j, k, r });

  const findEntity = (hash: number): entEntity | undefined => {
    const id = Object.assign(new mp.game.entEntityID(), { hash });
    return mp.game.ScriptGameInstance.FindEntityByID(id) ?? undefined;
  };

  const cameraComponent = (entity: entEntity) =>
    entity.FindComponentByName('camera') as gameCameraComponent | undefined;

  const setRestrictions = (active: boolean): void => {
    const effects = mp.game.ScriptGameInstance.GetStatusEffectSystem();
    const player = mp.game.GetPlayer();
    for (const effect of ENTRY_STATUS_EFFECTS) {
      try {
        if (active) {
          effects.ApplyStatusEffect(
            player.GetEntityID(),
            effect,
            player.GetRecordID(),
            player.GetEntityID(),
          );
        } else if (effects.HasStatusEffect(player.GetEntityID(), effect)) {
          mp.game.StatusEffectHelper.RemoveStatusEffect(
            mp.game.GetPlayerObject(),
            effect,
            undefined,
          );
        }
      } catch (err) {
        log(`CyberRP: status effect ${effect} failed`, err);
      }
    }
  };

  let customHud = false;
  const setHud = (visible: boolean, barsOnly = false): void => {
    const group = mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup(HUD_PATH);
    const options: Record<string, boolean> = hudOptions({ ...DEFAULT_HUD_OPTIONS, minimap: settings().minimap }, customHud);
    for (const v of group.GetVars(false)) {
      if (+String(v.GetType()) !== InGameConfigVarType.Bool) continue;
      const bool = v as ConfigVarBool;
      if (barsOnly && !['healthbar', 'stamina_oxygen'].includes(bool.GetName() as string)) continue;
      bool.SetValue(visible ? (options[bool.GetName() as string] ?? false) : false);
    }
  };

  const destroyCamera = (): void => {
    if (cameraHash === undefined) return;
    const hash = cameraHash;
    cameraHash = undefined;
    try {
      const entity = findEntity(hash);
      if (entity) cameraComponent(entity)?.Deactivate(0, false);
      mp.local.despawnObject(hash);
    } catch (err) {
      log('CyberRP: removing the entry camera failed', err);
    }
  };

  const createCamera = async (gen: number): Promise<void> => {
    const skinHash = mp.game.redResourceReferenceScriptToken.GetHash(CAMERA_SKIN);
    const rotation = mp.game.Quaternion.ToEulerAngles(quat(...CAMERA_ORIENTATION));
    const pos = vec3(...CAMERA_POSITION);
    const hash = mp.local.spawnObject(
      skinHash,
      0,
      pos.x,
      pos.y,
      pos.z,
      rotation.roll,
      rotation.pitch,
      rotation.yaw,
      false,
    );
    cameraHash = hash;

    const started = Date.now();
    let entity = findEntity(hash);
    while (!entity) {
      if (gen !== generation) return; // deactivated meanwhile: destroyCamera() handles it
      if (Date.now() - started > CAMERA_SPAWN_TIMEOUT_MS) {
        throw new Error('timed out waiting for the camera entity');
      }
      await new Promise((r) => setTimeout(r, CAMERA_POLL_MS));
      entity = findEntity(hash);
    }
    if (gen !== generation) return;
    const component = cameraComponent(entity);
    if (!component) throw new Error('camera component not found on entity');
    component.SetLocalOrientation(quat(...CAMERA_LOCAL_ORIENTATION));
    component.Activate(0, false);
  };

  const apply = (): void => {
    if (applied || !wanted || !gameLoaded) return;
    applied = true;
    const gen = generation;
    try {
      setHud(false);
    } catch (err) {
      log('CyberRP: hiding the HUD failed', err);
    }
    setRestrictions(true);
    createCamera(gen).catch((err) => log('CyberRP: entry camera failed', err));
  };

  const revert = (): void => {
    if (!applied) return;
    applied = false;
    destroyCamera();
    setRestrictions(false);
    try {
      setHud(true);
    } catch (err) {
      log('CyberRP: restoring the HUD failed', err);
    }
  };

  mp.game.onceGameLoaded(() => {
    gameLoaded = true;
    apply();
  });

  return {
    activate(): void {
      if (wanted) return;
      wanted = true;
      generation++;
      apply();
    },
    deactivate(): void {
      if (!wanted) return;
      wanted = false;
      generation++;
      revert();
    },
    needsHud(enabled: boolean) {
      customHud = enabled;
      if (!wanted && gameLoaded) {
        try { setHud(true, true); }
        catch (error) { log('CyberRP: updating native needs HUD failed', error); }
      }
    },
    isActive: () => wanted,
    /** for tests and diagnostics */
    isApplied: () => applied,
  };
}

export type EntryScene = ReturnType<typeof createEntryScene>;
