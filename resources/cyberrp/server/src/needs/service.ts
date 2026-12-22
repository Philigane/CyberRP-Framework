import type { RPPlayer, DeathReason } from '@cyberrp/sdk/types';
import type { NeedsConfig } from '../config/config';
import {
  DEFAULT_NEEDS,
  applyDelta,
  decay,
  parseNeeds,
  restoreFor,
  roundNeeds,
  starveFraction,
  wakeFloor,
  type Needs,
  type NeedKey,
} from './model';
type Player = { characterId: number; meta: RPPlayer['meta'] };
interface Deps {
  config: NeedsConfig;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(timer: unknown): void;
  players(): number[];
  player(id: number): Player | undefined;
  byCharacter(characterId: number): number | undefined;
  isDown(characterId: number): boolean;
  sendState(id: number, n: Needs): void;
  starve(id: number, fraction: number): void;
  emit(event: 'needs:changed', e: { characterId: number } & Needs): void;
  log(message: string, error?: unknown): void;
}
const keys = Object.keys(DEFAULT_NEEDS) as NeedKey[];
function same(a: Needs | undefined, b: Needs) {
  return !!a && keys.every((k) => a[k] === b[k]);
}
export function createNeedsService(d: Deps) {
  const sessions = new Map<number, { characterId: number; sent?: Needs }>();
  let timer: unknown;
  function current(id: number) {
    const session = sessions.get(id);
    const p = d.player(id);
    if (!session || !p || session.characterId !== p.characterId) return;
    return { id, p, session, n: parseNeeds(p.meta.get('needs')) };
  }
  function find(cid: number) {
    const id = d.byCharacter(cid);
    const row = id === undefined ? undefined : current(id);
    return row?.p.characterId === cid ? row : undefined;
  }
  function write(row: NonNullable<ReturnType<typeof current>>, next: Needs, event = false) {
    const { id, session, p, n } = row;
    p.meta.set('needs', next);
    const view = roundNeeds(next);
    if (!same(session.sent, view)) {
      d.sendState(id, view);
      session.sent = view;
    }
    if (event && !same(n, next)) d.emit('needs:changed', { characterId: p.characterId, ...next });
    return true;
  }
  function tick() {
    if (!d.config.enabled) return;
    for (const id of d.players()) {
      try {
        const row = current(id);
        if (!row || d.isDown(row.p.characterId)) continue;
        const next = decay(row.n, d.config, d.config.tickSeconds);
        write(row, next);
        const fraction = starveFraction(next, d.config);
        if (fraction > 0) d.starve(id, fraction);
      } catch (error) {
        d.log('CyberRP: needs tick failed player=' + id, error);
      }
    }
  }
  return {
    loaded(id: number) {
      const p = d.player(id);
      if (!p) return;
      sessions.set(id, { characterId: p.characterId });
      const row = current(id);
      if (row) write(row, row.n);
    },
    sync(id: number) {
      const row = current(id);
      if (row) d.sendState(id, roundNeeds(row.n));
    },
    dropped(id: number, characterId?: number) {
      if (characterId !== undefined && sessions.get(id)?.characterId !== characterId) return;
      sessions.delete(id);
    },
    itemUsed(id: number, item: string) {
      const delta = restoreFor(item, d.config);
      const row = delta && current(id);
      if (row) write(row, applyDelta(row.n, delta), true);
    },
    death(cid: number, reason: DeathReason) {
      const row = find(cid);
      if (row && reason !== 'revived') write(row, wakeFloor(row.n, d.config), true);
    },
    get: (cid: number) => find(cid)?.n,
    set(cid: number, partial: Partial<Needs>) {
      const row = find(cid);
      if (!row || !partial) return false;
      const next = { ...row.n };
      for (const k of keys)
        if (Object.hasOwn(partial, k)) {
          const v = partial[k];
          if (typeof v !== 'number' || !Number.isFinite(v)) return false;
          next[k] = v;
        }
      return write(row, parseNeeds(next), true);
    },
    add(cid: number, key: NeedKey, delta: number) {
      const row = find(cid);
      if (!row || !keys.includes(key) || !Number.isFinite(delta)) return false;
      return write(row, applyDelta(row.n, { [key]: delta }), true);
    },
    start() {
      if (timer === undefined) timer = d.setInterval(tick, d.config.tickSeconds * 1000);
    },
    stop() {
      if (timer !== undefined) d.clearInterval(timer);
      timer = undefined;
      sessions.clear();
    },
  };
}
export type NeedsService = ReturnType<typeof createNeedsService>;
