import {
  gameStatModifierType,
  gamedataStatPoolType,
  gameStatPoolModificationTypes,
  InGameConfigVarType,
} from '@cybermp/client-types/enums';
import type {
  gameConstantStatModifierData_Deprecated,
  ConfigVarBool,
  gameStatsObjectID,
  PlayerPuppet,
} from '@cybermp/client-types/game';
import { mp } from '../mp';
import { additiveCorrection, modifierPlan, regenerationStats, type OwnedModifiers } from './regeneration';

const restriction = 'GameplayRestriction.NoCameraControl';
export function createDeathGame(loaded: () => boolean, log: (message: string, error?: unknown) => void) {
  let seen = false,
    blocked = false,
    reported = false;
  const hud = new Map<ConfigVarBool, boolean>();
  let camera = false;
  let owned: OwnedModifiers<gameConstantStatModifierData_Deprecated> | undefined;
  function report() {
    log('CyberRP: death native menu seen=' + seen + ' blocked=' + blocked);
    reported = true;
  }
  mp.game.onInit(() => {
    try {
      mp.game.override('gameuiInGameMenuGameController', 'OnDisplayDeathMenu', (self, value, origin) => {
        if (!value || !loaded()) return origin.call(self, value);
        seen = blocked = true;
        if (reported) report();
        return true;
      });
    } catch (error) {
      log('CyberRP: death menu override unavailable', error);
    }
    try {
      mp.game.observe('MenuScenario_DeathMenu', 'OnEnterScenario', (self) => {
        if (!loaded()) return;
        seen = true;
        blocked = false;
        try {
          blocked = self.OnCloseDeathMenu();
        } catch (error) {
          log('CyberRP: death menu close failed', error);
        }
        if (reported) report();
      });
    } catch (error) {
      log('CyberRP: death menu observer unavailable', error);
    }
  });
  function lock() {
    if (!reported) report();
    try {
      const group = mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup('/interface/hud');
      for (const v of group.GetVars(false)) {
        if (Number(String(v.GetType())) !== InGameConfigVarType.Bool) continue;
        const item = v as ConfigVarBool;
        hud.set(item, item.GetValue());
        item.SetValue(false);
      }
    } catch (error) {
      log('CyberRP: HUD hide failed', error);
    }
    try {
      const player = mp.game.GetPlayer();
      const effects = mp.game.ScriptGameInstance.GetStatusEffectSystem();
      const id = player.GetEntityID();
      if (!effects.HasStatusEffect(id, restriction)) {
        effects.ApplyStatusEffect(id, restriction, player.GetRecordID(), id);
        camera = true;
      }
    } catch (error) {
      log('CyberRP: camera lock failed', error);
    }
  }
  function unlock() {
    seen = blocked = reported = false;
    for (const [item, value] of hud) {
      try {
        item.SetValue(value);
      } catch (error) {
        log('CyberRP: HUD restore failed', error);
      }
    }
    hud.clear();
    if (camera) {
      try {
        const actor = mp.game.GetPlayerObject();
        if (actor) mp.game.StatusEffectHelper.RemoveStatusEffect(actor, restriction, undefined);
      } catch (error) {
        log('CyberRP: camera unlock failed', error);
      }
      camera = false;
    }
  }
  return {
    lock,
    unlock,
    report: () => {
      if (!reported) report();
    },
    regeneration(enabled: boolean) {
      let diagnostic = 'ooc=?/? combat=?/? unavailable';
      try {
        const player = mp.game.GetPlayer();
        if (!player) return false;
        const entity = player.GetEntityID();
        const id = entity as unknown as gameStatsObjectID;
        const stats = mp.game.ScriptGameInstance.GetStatsSystem();
        const pools = mp.game.ScriptGameInstance.GetStatPoolsSystem();
        const plan = modifierPlan(owned, entity.hash, enabled);
        // Keep all outstanding handles reachable if a native call throws mid-cleanup.
        const modifiers = [...plan.remove];
        owned = { hash: entity.hash, modifiers };
        for (const modifier of plan.remove) {
          if (stats.RemoveModifier(id, modifier)) modifiers.splice(modifiers.indexOf(modifier), 1);
        }
        let complete = modifiers.length === 0;
        for (const statType of plan.add) {
          // A failed removal may still own this stat. Don't stack the same modifier.
          if (modifiers.some((m) => m.statType === statType)) continue;
          const multiplier = new mp.game.gameConstantStatModifierData_Deprecated();
          multiplier.statType = statType;
          multiplier.modifierType = gameStatModifierType.Multiplier;
          multiplier.value = 0;
          const added = stats.AddModifier(id, multiplier);
          if (added) modifiers.push(multiplier);
          const correction = additiveCorrection(stats.GetStatValue(id, statType));
          if (correction === undefined) {
            if (!added) complete = false;
            continue;
          }
          // Replace an ineffective multiplier instead of stacking two corrections.
          if (added) {
            if (!stats.RemoveModifier(id, multiplier)) {
              complete = false;
              continue;
            }
            modifiers.pop();
          }
          const offset = new mp.game.gameConstantStatModifierData_Deprecated();
          offset.statType = statType;
          offset.modifierType = gameStatModifierType.Additive;
          offset.value = correction;
          if (stats.AddModifier(id, offset)) modifiers.push(offset);
          else complete = false;
        }
        const health = gamedataStatPoolType.Health;
        const kind = gameStatPoolModificationTypes.Regeneration;
        if (enabled) {
          pools.RequestResetingModifier(id, health, kind);
        } else {
          // A disabled modifier lets the engine fall back to the pool's own
          // regeneration. An enabled one at 0 per second replaces it.
          const modifier = new mp.game.gameStatPoolModifier();
          modifier.enabled = true;
          modifier.valuePerSec = 0;
          modifier.rangeBegin = 0;
          modifier.rangeEnd = 100;
          modifier.startDelay = 0;
          modifier.delayOnChange = false;
          modifier.usingPointValues = false;
          pools.RequestSettingModifier(id, health, kind, modifier);
        }
        const values = regenerationStats.map((stat) => stats.GetStatValue(id, stat));
        const failed = !enabled && values.some((value) => value !== 0);
        diagnostic = 'ooc=' + values[0] + '/' + values[1] + ' combat=' + values[2] + '/' + values[3];
        if (failed) diagnostic += ' not-zeroed';
        if (!complete) diagnostic += ' modifier-error';
        return complete && !failed;
      } catch (error) {
        log('CyberRP: health regeneration request failed', error);
        return false;
      } finally {
        log('CyberRP: health regeneration enabled=' + enabled + ' ' + diagnostic);
      }
    },
    health() {
      const player = mp.game.GetPlayer();
      if (!player) return NaN;
      return mp.game.ScriptGameInstance.GetStatPoolsSystem().GetStatPoolValue(
        player.GetEntityID() as unknown as gameStatsObjectID, gamedataStatPoolType.Health, false);
    },
    putDown() {
      const player = mp.game.GetPlayer();
      if (!player) return false;
      mp.game.ScriptGameInstance.GetStatPoolsSystem().RequestSettingStatPoolValueIgnoreChangeMode(
        player.GetEntityID() as unknown as gameStatsObjectID,
        gamedataStatPoolType.Health,
        0,
        new mp.game.gameObject(),
        false,
      );
      return true;
    },
    sample(playerDown: (p: PlayerPuppet) => boolean) {
      const player = mp.game.GetPlayer();
      if (!player) return;
      const down =
        playerDown(player) ||
        mp.game.ScriptGameInstance.GetStatPoolsSystem().GetStatPoolValue(
          player.GetEntityID() as unknown as gameStatsObjectID,
          gamedataStatPoolType.Health,
          false,
        ) === 0;
      if (down) return { down, z: NaN, vehicle: false };
      return {
        down,
        z: player.GetWorldPosition().z,
        vehicle: !!mp.game.GetMountedVehicle(mp.game.GetPlayerObject()),
      };
    },
  };
}
