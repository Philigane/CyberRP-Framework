import type { MpClient } from '@cybermp/client-types';
import { describe, expect, it } from 'vitest';
import { CAMERA_SKIN, createEntryScene } from '../src/entry-scene';

describe('entry scene', () => {
  it('uses the exact camera resource path (backslashes, as in the game files)', () => {
    expect(CAMERA_SKIN).toBe(String.raw`base\entities\cameras\simple_free_camera.ent`);
  });
});

/** A game that is already loaded, with a HUD made of the boolean options given. */
function fakeGame(hudOptions: string[]) {
  const values = new Map<string, boolean>();
  const vars = hudOptions.map((name) => ({
    GetType: () => 1,
    GetName: () => name,
    SetValue: (value: boolean) => { values.set(name, value); },
  }));
  const mp = {
    game: {
      onceGameLoaded: (cb: () => void) => cb(),
      ScriptGameInstance: {
        GetSettingsSystem: () => ({ GetGroup: () => ({ GetVars: () => vars }) }),
        GetStatusEffectSystem: () => ({ HasStatusEffect: () => false }),
      },
      GetPlayer: () => ({ GetRecordID: () => 0, GetEntityID: () => 0 }),
      GetPlayerObject: () => ({}),
      StatusEffectHelper: { ApplyStatusEffect: () => {}, RemoveStatusEffect: () => {} },
    },
    local: { despawnObject: () => {} },
  } as unknown as MpClient;
  return { mp, values };
}

describe('entry scene HUD', () => {
  it('restores the minimap from the server settings read at the spawn', async () => {
    const { InGameConfigVarType } = await import('@cybermp/client-types/enums');
    const hud = fakeGame(['minimap', 'healthbar']);
    // the fake type must be the Bool type the scene looks for
    for (const v of (hud.mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup('') as any).GetVars(false)) {
      v.GetType = () => InGameConfigVarType.Bool;
    }
    let settings = { minimap: true, keepVehicleCamera: false };
    const scene = createEntryScene(hud.mp, () => {}, () => settings);
    scene.activate();
    expect(hud.values.get('minimap')).toBe(false);
    settings = { minimap: false, keepVehicleCamera: false };
    scene.deactivate();
    expect(hud.values.get('minimap')).toBe(false);
    expect(hud.values.get('healthbar')).toBe(true);
  });

  it('keeps the minimap by default', async () => {
    const { InGameConfigVarType } = await import('@cybermp/client-types/enums');
    const hud = fakeGame(['minimap']);
    for (const v of (hud.mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup('') as any).GetVars(false)) {
      v.GetType = () => InGameConfigVarType.Bool;
    }
    const scene = createEntryScene(hud.mp);
    scene.activate();
    scene.deactivate();
    expect(hud.values.get('minimap')).toBe(true);
  });
});

it('restores needs HUD settings across entry and toggles only the two bars',async()=>{
 const { InGameConfigVarType }=await import('@cybermp/client-types/enums');
 const hud=fakeGame(['healthbar','stamina_oxygen','minimap']);
 for(const v of (hud.mp.game.ScriptGameInstance.GetSettingsSystem().GetGroup('') as any).GetVars(false))v.GetType=()=>InGameConfigVarType.Bool;
 const scene=createEntryScene(hud.mp);
 scene.activate();scene.needsHud(true);scene.deactivate();
 expect(hud.values.get('healthbar')).toBe(false);
 expect(hud.values.get('stamina_oxygen')).toBe(false);
 expect(hud.values.get('minimap')).toBe(true);
 scene.needsHud(false);expect(hud.values.get('healthbar')).toBe(true);
});
