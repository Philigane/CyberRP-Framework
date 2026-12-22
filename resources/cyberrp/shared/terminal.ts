/** Organisation and job agency terminals: world computers whose native screen the server drives. */
export type TerminalRole = 'org' | 'agency';
export interface TerminalRow { text: string; sub: string; actions: { id: string; label: string }[] }
export interface TerminalTab { id: string; label: string; active: boolean }
/** Texts are already localized by the server. */
export type TerminalView =
  // shared by every viewer: each draws `start`, and the agency title, in their own language (lot 11h)
  | { kind: 'idle'; title: string; start: string; agency?: true }
  | { kind: 'scan'; title: string; name: string; endsAt: number }
  | { kind: 'duty'; title: string; heading: string; detail: string; take: string; cancel: string }
  | { kind: 'list'; title: string; heading: string; tabs: TerminalTab[]; rows: TerminalRow[]; first: number; more: boolean; empty: string; dutyOff?: string }
  | { kind: 'amount'; title: string; heading: string; digits: string }
  | { kind: 'confirm'; title: string; heading: string; detail: string }
  | { kind: 'result'; title: string; ok: boolean; text: string; detail: string };
export type TerminalButton = `ttab:${string}` | `trow:${number}:${string}` | 'duty:on' | 'duty:off';
export const TERMINAL_ROWS = 4;
