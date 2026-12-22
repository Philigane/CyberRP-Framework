import type { ActionDecl } from './ui';
export interface KeybindAction extends ActionDecl {
  owner: string;
  key: string | null;
  unavailable?: boolean;
}
export interface KeybindsView {
  actions: KeybindAction[];
  emotes: { id: string; emote: string; loop: boolean }[];
  maxQuickEmotes: number;
}
export interface CapturedKey {
  key: string;
  status: 'key' | 'cancel' | 'forbidden';
  serial: number;
}
