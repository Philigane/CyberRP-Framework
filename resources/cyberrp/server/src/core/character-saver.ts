import type { CyberRPEvents, Db, Vector3 } from '@cyberrp/sdk/types';
import type { Emitter } from './emitter';
import type { ExtensionRegistry } from './extension-registry';
import type { PlayerRegistry } from './player-registry';
import type { PlayerState } from './rp-player';
import { saveCharacterState } from '../repos/characters.repo';
import { isPlayablePosition } from '../mp-position';

export interface CharacterSaverDeps {
  /** Await inventory writes after synchronous characterSaving listeners. */
  drainInventory?(characterId: number): Promise<void>;
  db: Db;
  players: PlayerRegistry;
  extensions: ExtensionRegistry;
  emitter: Emitter<CyberRPEvents>;
  /** current in-game heading; falls back to the last saved one */
  getYaw?(mpPlayerId: number): number | undefined;
  /** injectable for tests */
  saveCharacterState?: typeof saveCharacterState;
}

/**
 * Persists a loaded character in one transaction (core state, then every
 * extension). Saves of the same character are queued: one promise chain per
 * characterId, each save reading the state when it actually runs, so the last
 * queued save always writes the most recent state.
 */
export class CharacterSaver {
  private readonly chains = new Map<number, Promise<void>>();

  constructor(private readonly deps: CharacterSaverDeps) {}

  save(mpPlayerId: number, confirmed?: Vector3 & { yaw: number }): Promise<void> {
    const state = this.deps.players.state(mpPlayerId);
    if (!state) return Promise.resolve();
    const characterId = state.character.id;
    const previous = this.chains.get(characterId) ?? Promise.resolve();
    // A failed save must not block the next one in the queue.
    const run = previous.catch(() => {}).then(() => this.write(mpPlayerId, state, confirmed));
    const tail = run.catch(() => {});
    this.chains.set(characterId, tail);
    void tail.then(() => {
      if (this.chains.get(characterId) === tail) this.chains.delete(characterId);
    });
    return run;
  }

  /** Resolves once every queued save has settled. */
  async idle(): Promise<void> {
    while (this.chains.size > 0) {
      await Promise.all([...this.chains.values()]);
    }
  }

  private async write(
    mpPlayerId: number,
    state: PlayerState,
    confirmed?: Vector3 & { yaw: number },
  ): Promise<void> {
    if (!state.valid) return;
    const handle = this.deps.players.get(mpPlayerId);
    if (!handle) return;
    this.deps.emitter.emit('characterSaving', handle);
    try { await this.deps.drainInventory?.(state.character.id); }
    catch (error) { console.error('[inventory] drain failed for character ' + state.character.id, error); }

    let position = state.character.position;
    let yaw = state.character.yaw;
    try {
      const currentPosition = confirmed
        ? { x: confirmed.x, y: confirmed.y, z: confirmed.z }
        : handle.getPosition();
      if (isPlayablePosition(currentPosition)) {
        position = currentPosition;
        const currentYaw = confirmed?.yaw ?? this.deps.getYaw?.(mpPlayerId);
        if (typeof currentYaw === 'number' && Number.isFinite(currentYaw)) yaw = currentYaw;
      }
    } catch {
      // The entity may already be gone during disconnect.
    }
    const persist = this.deps.saveCharacterState ?? saveCharacterState;
    const characterId = state.character.id;

    await this.deps.db.transaction(async (tx) => {
      await persist(tx, characterId, position, yaw, state.character.metadata);
      await this.deps.extensions.saveAll(characterId, state.ext, tx);
    });
    state.character.position = position;
    state.character.yaw = yaw;
  }
}
