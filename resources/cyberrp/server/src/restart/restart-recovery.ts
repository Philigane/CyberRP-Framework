import type { Db } from '../db/db';
import { takeRestartSessions, type RestartRow } from '../repos/restart-sessions.repo';
import type { SessionState } from '../session/session-state';

/** What recovery needs from the session manager. */
export interface RestartSessionPort {
  adopt(mpPlayerId: number, row: RestartRow): Promise<boolean>;
}

export type SessionSnapshot = Array<{ mpPlayerId: number; state: SessionState }>;

/** One row per player whose state is worth restoring (login/connecting are not). */
export function snapshotForRestart(
  sessions: SessionSnapshot,
  getPlayerInfo: (mpPlayerId: number) => { ip: string; nickname: string },
): RestartRow[] {
  const rows: RestartRow[] = [];
  for (const { mpPlayerId, state } of sessions) {
    if (
      state.kind !== 'playing' &&
      state.kind !== 'creating' &&
      state.kind !== 'selecting'
    ) {
      continue;
    }
    const { ip, nickname } = getPlayerInfo(mpPlayerId);
    rows.push({
      mpPlayerId,
      ip,
      nickname,
      accountId: state.accountId,
      characterId: state.kind === 'playing' ? state.characterId : null,
      state: state.kind,
    });
  }
  return rows;
}

/**
 * Gives a player still connected across a core restart their session back,
 * from the `restart_sessions` rows (same player id, ip and nickname).
 *
 * Accepted risk (final review I3): the rows are refreshed every 10 s while the
 * core runs (the runtime drops the async part of resourceStop), so they exist
 * at all times, not only during a core restart. After a crash or restart of
 * the whole server process, a connection that reuses a player id with the same
 * ip and nickname within the 120 s TTL is adopted without a token or password.
 * Nicknames are client-chosen and players behind a shared IP (CGNAT) share the
 * ip. A per-process boot marker would close this window, but no value is
 * known to survive a resource reload and not a process restart: `globalThis`
 * is per resource (spike of 19/11/2026), and neither `process` nor
 * `mp.meta.setGlobalMeta` has a documented lifetime. Revisit when the runtime
 * documents one, or require the client token in `hello` on resume.
 */
export class RestartRecovery {
  private rows = new Map<number, RestartRow>();

  constructor(
    private readonly sessions: RestartSessionPort,
    private readonly log: (message: string, error?: unknown) => void = () => {},
  ) {}

  /** Takes the unexpired rows from the database and keeps them in memory. */
  async load(db: Db): Promise<void> {
    const rows = await takeRestartSessions(db);
    this.rows = new Map(rows.map((r) => [r.mpPlayerId, r]));
    this.log(`CyberRP: ${rows.length} restart row(s) loaded`);
  }

  /** True when the player got their session back. A row is used at most once. */
  async tryResume(player: {
    id: number;
    ip: string;
    nickname: string;
  }): Promise<boolean> {
    const row = this.rows.get(player.id);
    if (!row) return false;
    this.rows.delete(player.id);
    if (row.ip !== player.ip || row.nickname !== player.nickname) {
      this.log(`CyberRP: restart row of player ${player.id} ignored (ip or nickname differs)`);
      return false;
    }
    let adopted = false;
    try {
      adopted = await this.sessions.adopt(player.id, row);
    } catch (err) {
      this.log(`CyberRP: adopting the session of player ${player.id} failed`, err);
      adopted = false;
    }
    this.log(
      `CyberRP: player ${player.id} ${adopted ? 'resumed' : 'not resumed'} after restart (${row.state})`,
    );
    return adopted;
  }

  forget(mpPlayerId: number): void {
    this.rows.delete(mpPlayerId);
  }
}
