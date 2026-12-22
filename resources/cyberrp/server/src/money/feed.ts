import type { MachineFeedItem, MachineView } from '../../../shared/money';
import type { Machine } from './machines';

/** The money.machines contract caps the list. */
const MAX_ITEMS = 128;
type Position = { x: number; y: number; z: number };

/**
 * Sends each player the bank machine screens around it, only when that set or
 * a view changed. Nothing in an item identifies a player: `mine` is computed
 * for each recipient.
 */
export function createMachineFeed(d: {
  machines(): Machine[];
  view(id: string): { view: MachineView; user: number | null };
  players(): number[];
  position(id: number): Position | undefined;
  dimension(id: number): number | undefined;
  radius: number;
  send(id: number, items: MachineFeedItem[]): void;
}) {
  const last = new Map<number, string>();
  const around = (id: number, all: Machine[]): MachineFeedItem[] | undefined => {
    const pos = d.position(id);
    const dimension = d.dimension(id);
    if (!pos || dimension === undefined) return undefined;
    const dist = (m: Machine) => Math.hypot(m.x - pos.x, m.y - pos.y, m.z - pos.z);
    return all.filter(m => m.enabled && m.dimension === dimension && dist(m) <= d.radius)
      .sort((a, b) => dist(a) - dist(b)).slice(0, MAX_ITEMS)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map(m => {
        const { view, user } = d.view(m.id);
        return { id: m.id, x: m.x, y: m.y, z: m.z, yaw: m.yaw, source: m.source, model: m.model, view, mine: user === id };
      });
  };
  const push = (id: number, all: Machine[], force: boolean): void => {
    const items = around(id, all);
    if (!items) return;
    const signature = JSON.stringify(items);
    if (!force && signature === (last.get(id) ?? '[]')) return;
    last.set(id, signature);
    d.send(id, items);
  };
  const sync = (): void => {
    const all = d.machines();
    const present = d.players();
    for (const id of [...last.keys()]) if (!present.includes(id)) last.delete(id);
    for (const id of present) push(id, all, false);
  };
  return {
    tick: sync,
    /** Screens that changed; the signatures keep unchanged ones from being resent. */
    dirty(ids: string[]): void { if (ids.length) sync(); },
    /** A client (re)loaded: resend its current set. */
    arrived(id: number): void { push(id, d.machines(), true); },
    forget(id: number): void { last.delete(id); },
  };
}
