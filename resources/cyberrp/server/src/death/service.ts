import type { CyberRPEvents, DeathReason, RPPlayer } from '@cyberrp/sdk/types';
import type { DeathState, Pose, WakeRequest, DeathResume } from './schema';

interface Deps {
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  player(id: number): { characterId: number; meta: RPPlayer['meta']; appearance: boolean } | undefined;
  resume(id: number, request: DeathResume): void;
  config: { timeoutSeconds: number; abandonHoldSeconds: number; wakeHealth: number };
  hospitalPoint(id: number): Pose;
  sendState(id: number, state: DeathState): void;
  requestWake(id: number, request: WakeRequest): Promise<boolean>;
  savePosition(id: number, point: Pose): Promise<void>;
  unstuck(id: number): boolean;
  emit<K extends 'death' | 'down' | 'playerRespawned'>(
    event: K,
    ...payload: Parameters<CyberRPEvents[K]>
  ): void;
  log(message: string, error?: unknown): void;
}
interface Episode {
  id: number;
  characterId: number;
  endsAt: number;
  hospital: Pose;
  timer: unknown;
  busy: boolean;
  timeoutPending?: boolean;
}

export function createDeathService(d: Deps) {
  // The persisted flag is consumed on load. Keep it recoverable until the client reports down.
  const resuming = new Map<number, number>();
  const active = new Map<number, Episode>();
  const lastRescue = new Map<number, number>();
  let requestId = 0;
  const byCharacter = (characterId: number) =>
    [...active.values()].find((e) => e.characterId === characterId);
  const current = (e: Episode) => active.get(e.id) === e && d.player(e.id)?.characterId === e.characterId;
  function remove(e: Episode) {
    d.clearTimer(e.timer);
    active.delete(e.id);
  }
  function finish(e: Episode, reason: DeathReason) {
    if (!current(e)) return false;
    remove(e);
    d.sendState(e.id, { down: false });
    d.emit('death', { characterId: e.characterId, reason });
    d.emit('playerRespawned', { playerId: e.id, characterId: e.characterId });
    return true;
  }
  async function wake(e: Episode | undefined, reason: DeathReason, health: number, local = false) {
    if (!e || !current(e) || e.busy || !Number.isFinite(health) || !(health > 0 && health <= 1)) return false;
    e.busy = true;
    const pose = local ? null : e.hospital;
    try {
      for (let attempt = 1; attempt <= 2; attempt++) {
        let ok = false;
        try {
          ok = await d.requestWake(e.id, { requestId: ++requestId, pose, healthFraction: health });
        } catch (error) {
          d.log('CyberRP: wake RPC failed', error);
        }
        if (!current(e)) return false;
        if (!ok) {
          d.log('CyberRP: wake unconfirmed character=' + e.characterId + ' attempt=' + attempt);
          continue;
        }
        if (pose) {
          try {
            await d.savePosition(e.id, pose);
          } catch (error) {
            d.log('CyberRP: confirmed hospital save failed', error);
          }
        }
        return finish(e, reason);
      }
      arm(e);
      return false;
    } finally {
      e.busy = false;
    }
  }
  function sync(id: number) {
    const e = active.get(id);
    d.sendState(
      id,
      e
        ? { down: true, endsAt: e.endsAt, abandonHoldMs: d.config.abandonHoldSeconds * 1000 }
        : { down: false },
    );
  }
  function down(id: number) {
    const p = d.player(id);
    if (!p) return;
    if (active.has(id)) return sync(id);
    resuming.delete(id);
    const e: Episode = {
      id,
      characterId: p.characterId,
      endsAt: 0,
      hospital: d.hospitalPoint(id),
      timer: undefined,
      busy: false,
    };
    active.set(id, e);
    arm(e);
    d.emit('down', { characterId: e.characterId, endsAt: e.endsAt });
  }
  function arm(e: Episode) {
    if (e.timer !== undefined) d.clearTimer(e.timer);
    const ms = d.config.timeoutSeconds * 1000;
    e.endsAt = d.now() + ms;
    e.timeoutPending = false;
    e.timer = d.setTimer(() => {
      if (e.busy) e.timeoutPending = true;
      else void wake(e, 'timeout', d.config.wakeHealth);
    }, ms);
    sync(e.id);
  }
  function dropped(id: number) {
    lastRescue.delete(id);
    const e = active.get(id);
    const characterId = e?.characterId ?? resuming.get(id);
    if (e) remove(e);
    resuming.delete(id);
    if (characterId === undefined) return;
    const player = d.player(id);
    if (player?.characterId === characterId) player.meta.set('death', { down: true });
  }
  return {
    down,
    dropped,
    loaded(id: number) {
      const player = d.player(id);
      if (player?.meta.get<{ down: boolean }>('death')?.down !== true) return;
      player.meta.set('death', undefined);
      resuming.set(id, player.characterId);
      d.resume(id, { characterId: player.characterId, appearance: player.appearance });
    },
    sync,
    isResuming: (characterId: number) => [...resuming.values()].includes(characterId),
    isDown: (characterId: number) => !!byCharacter(characterId),
    abandon: (id: number) => wake(active.get(id), 'abandon', d.config.wakeHealth),
    revive: (characterId: number, options?: { health?: number }) =>
      wake(byCharacter(characterId), 'revived', options?.health ?? 1, true),
    respawnAtHospital: (characterId: number, reason: DeathReason = 'abandon') =>
      wake(byCharacter(characterId), reason, d.config.wakeHealth),
    adminHealed(id: number) {
      const e = active.get(id);
      return !!e && !e.busy && finish(e, 'revived');
    },
    // Reserve the same episode while the existing admin health RPC is in flight.
    async adminHeal(id: number, heal: () => Promise<boolean>) {
      const e = active.get(id);
      if (!e) return heal();
      if (e.busy || !current(e)) return false;
      e.busy = true;
      let confirmed = false;
      try {
        confirmed = await heal();
        return confirmed && current(e);
      } finally {
        e.busy = false;
        if (!confirmed && e.timeoutPending) void wake(e, 'timeout', d.config.wakeHealth);
      }
    },
    fallRescue(id: number) {
      const now = d.now();
      if (!d.player(id) || active.has(id) || now - (lastRescue.get(id) ?? -Infinity) < 15000) return false;
      lastRescue.set(id, now);
      d.log('CyberRP: automatic unstuck player=' + id);
      return d.unstuck(id);
    },
    stop() {
      for (const id of [...active.keys(), ...resuming.keys()]) dropped(id);
      lastRescue.clear();
    },
  };
}
export type DeathService = ReturnType<typeof createDeathService>;
