import type { CharacterInfo, Locale, RPPlayer, Vector3 } from '@cyberrp/sdk/types';
import { CyberRPStaleHandle } from '@cyberrp/sdk/errors';
import type { CharacterRow } from '../repos/characters.repo';

export interface ExtensionSlot {
  ok: boolean;
  data: unknown;
}

export interface PlayerState {
  mpPlayerId: number;
  accountId: number;
  character: CharacterRow;
  locale: Locale;
  ext: Record<string, ExtensionSlot>;
  valid: boolean;
}

export interface RPPlayerDeps {
  /** current in-game position (wraps mp.players.at(id).position) */
  getMpPosition(mpPlayerId: number): Vector3;
  /** client RPC (Task 12) */
  teleport(mpPlayerId: number, p: Vector3, yaw?: number): void;
  kick(mpPlayerId: number, reason: string): void;
  /** persists the player (transactional save owned by the session layer) */
  save(player: RPPlayer): Promise<void>;
}

/**
 * Builds the live handle for a player. Every behaviour (not the plain
 * identity fields, nor isValid) throws CyberRPStaleHandle once `state.valid`
 * is false, so code holding a handle across a disconnect fails loudly.
 */
export function createRPPlayer(
  state: PlayerState,
  deps: RPPlayerDeps,
): RPPlayer {
  const guard = (member: string): void => {
    if (!state.valid) throw new CyberRPStaleHandle(member);
  };

  const c = state.character;
  const info: Readonly<CharacterInfo> = Object.freeze({
    id: c.id,
    firstname: c.firstname,
    lastname: c.lastname,
    birthdate: c.birthdate,
    sex: c.sex,
    description: c.description,
  });

  const meta: RPPlayer['meta'] = {
    get<V = unknown>(key: string): V | undefined {
      guard('meta.get');
      return state.character.metadata[key] as V | undefined;
    },
    set(key: string, value: unknown): void {
      guard('meta.set');
      state.character.metadata[key] = value;
    },
  };

  const player: RPPlayer = {
    get id() {
      return state.mpPlayerId;
    },
    get accountId() {
      return state.accountId;
    },
    character: info,
    name: `${c.firstname} ${c.lastname}`,
    get locale() {
      return state.locale;
    },
    meta,
    get ext() {
      guard('ext');
      const out: Record<string, unknown> = {};
      for (const [name, slot] of Object.entries(state.ext)) {
        if (slot.ok) out[name] = slot.data;
      }
      return out;
    },
    getPosition() {
      guard('getPosition');
      return deps.getMpPosition(state.mpPlayerId);
    },
    setPosition(p, yaw) {
      guard('setPosition');
      deps.teleport(state.mpPlayerId, p, yaw);
    },
    save() {
      guard('save');
      return deps.save(player);
    },
    kick(reason) {
      guard('kick');
      deps.kick(state.mpPlayerId, reason);
    },
    isValid() {
      return state.valid;
    },
  };
  return player;
}
