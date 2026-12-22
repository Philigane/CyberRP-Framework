import { EInputAction, EInputKey } from '@cybermp/client-types/enums';
import { defaultVoiceRange, isVoiceRange, nextVoiceRange, type VoiceRange } from '../../shared/voice-range';
import type { StorageLike } from './token-store';

export const voiceRangeKey = EInputKey.IK_F11;
export const VOICE_RANGE_STORAGE_KEY = 'cyberrp.voiceRange';

/**
 * The player's voice range: cycled with the range key, remembered between
 * sessions, shown on the HUD (`show(range)`, or `show(null)` to hide it).
 */
export function createVoiceRange(options: {
  storage: StorageLike;
  /** the range key may cycle now (in game, no menu open) */
  canCycle: () => boolean;
  show: (range: VoiceRange | null) => void;
  log?: (message: string, error?: unknown) => void;
}) {
  const { storage, canCycle, show, log = () => {} } = options;
  let range = load();
  let visible = false;

  function load(): VoiceRange {
    try {
      const raw = storage.get(VOICE_RANGE_STORAGE_KEY);
      let value: unknown = raw;
      try { value = JSON.parse(raw); } catch { /* plain text */ }
      return isVoiceRange(value) ? value : defaultVoiceRange;
    } catch {
      return defaultVoiceRange;
    }
  }

  function save() {
    try {
      storage.set(VOICE_RANGE_STORAGE_KEY, range);
      storage.save();
    } catch (error) {
      log('CyberRP: saving the voice range failed', error);
    }
  }

  function push() {
    try { show(visible ? range : null); } catch (error) { log('CyberRP: showing the voice range failed', error); }
  }

  return {
    get: () => range,
    /** Shows the icon (character in game) or hides it. */
    setVisible(next: boolean) {
      visible = next;
      push();
    },
    /** Re-sends the current state, e.g. once the page is ready. */
    refresh: push,
    cycle() {
      range = nextVoiceRange(range);
      save();
      push();
      return range;
    },
    /** For `mp.game.onInputKeyEvent`. Returns true when the key was used. */
    onKey(action: EInputAction, key: EInputKey): boolean {
      if (action !== EInputAction.IACT_Press || key !== voiceRangeKey || !visible || !canCycle()) return false;
      this.cycle();
      return true;
    },
  };
}
