import type { RPPlayer } from '@cyberrp/sdk/types';
import {
  createRPPlayer,
  type PlayerState,
  type RPPlayerDeps,
} from './rp-player';

interface Entry {
  state: PlayerState;
  player: RPPlayer;
}

export class PlayerRegistry {
  private readonly entries = new Map<number, Entry>();

  constructor(private readonly deps: RPPlayerDeps) {}

  add(state: PlayerState): RPPlayer {
    const previous = this.entries.get(state.mpPlayerId);
    // Never leave a live handle behind a replaced entry.
    if (previous && previous.state !== state) previous.state.valid = false;
    const player = createRPPlayer(state, this.deps);
    this.entries.set(state.mpPlayerId, { state, player });
    return player;
  }

  get(id: number): RPPlayer | undefined {
    return this.entries.get(id)?.player;
  }

  /** internal state of one loaded player */
  state(id: number): PlayerState | undefined {
    return this.entries.get(id)?.state;
  }

  all(): RPPlayer[] {
    return [...this.entries.values()].map((e) => e.player);
  }

  byCharacterId(id: number): RPPlayer | undefined {
    for (const e of this.entries.values()) {
      if (e.state.character.id === id) return e.player;
    }
    return undefined;
  }

  /** internal states of the loaded players (for the extension registry) */
  states(): PlayerState[] {
    return [...this.entries.values()].map((e) => e.state);
  }

  remove(id: number): void {
    const e = this.entries.get(id);
    if (!e) return;
    e.state.valid = false;
    this.entries.delete(id);
  }

  invalidateAll(): void {
    for (const e of this.entries.values()) e.state.valid = false;
    this.entries.clear();
  }
}
