import { proxy } from 'valtio';
import type { CapturedKey, KeybindsView } from '../../../shared/keybinds';
export const keybinds = proxy<{
  view: KeybindsView;
  captured: CapturedKey | null;
}>({
  view: { actions: [], emotes: [], maxQuickEmotes: 10 },
  captured: null,
});
