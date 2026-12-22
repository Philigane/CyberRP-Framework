export interface NeedsView {
  health: number;
  stamina: number;
  hunger: number;
  thirst: number;
  cyberpsychosis: number;
  /** Which need icons the HUD draws: under their threshold, or all while the reveal key is held. */
  show: NeedsShow;
}
export interface NeedsShow {
  hunger: boolean;
  thirst: boolean;
  cyberpsychosis: boolean;
}
export const NEEDS_VIEW_FIELDS = ['health', 'stamina', 'hunger', 'thirst', 'cyberpsychosis'] as const;
