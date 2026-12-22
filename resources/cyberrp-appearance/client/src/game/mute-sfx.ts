import { InGameConfigVarType } from '@cybermp/client-types/enums';
import type { ConfigVarInt } from '@cybermp/client-types/game';
import { mp } from './mp';

/**
 * Sets the sound effects volume to 0 (the editor open and close sounds use
 * it) and returns the function that puts it back. Music, dialogue and radio
 * volumes are left alone. The volume comes back by itself after `safetyMs`.
 */
export function muteSfx(safetyMs = 40_000): () => void {
  let restore = () => {};
  try {
    const volume = mp.game.ScriptGameInstance.GetSettingsSystem().GetVar(
      '/audio/volume',
      'SfxVolume',
    );
    if (+String(volume.GetType()) === InGameConfigVarType.Int) {
      const sfx = volume as ConfigVarInt;
      const before = Number(sfx.GetValue());
      sfx.SetValue(0);
      let done = false;
      restore = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          sfx.SetValue(before);
        } catch {}
      };
      const timer = setTimeout(restore, safetyMs);
    }
  } catch {
    // No setting found: the pass runs with the sound on.
  }
  return () => restore();
}
