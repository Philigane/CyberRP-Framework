import type { MpClient } from '@cybermp/client-types';
import type { Locale } from '@cyberrp/sdk/types';
import type { Button, MachineFeedItem, MachineView } from '../../../shared/money';
import { createInk, type Mismatch, type Surface } from './ink';
import { layout } from './layout';
import { createCloseViewWatch } from './close-view';
import { createMachineObjects, type MachineObject } from './screens';

type Log = (message: string, error?: unknown) => void;

/** The server's default `scanMs`: the client has no config channel, the scan start comes from `endsAt`. */
export const SCAN_MS = 2000;
/** The scan line moves every frame; the rest (binding, liveness, locale) is checked less often. */
const FRAME_MS = 16;
const MAINTENANCE_FRAMES = 30;
/**
 * After a render, its placements are applied again at these delays (ms): properties set in the
 * frame a widget is created may be partly lost in game (seen: misplaced texts, white fills).
 */
export const REAPPLY_MS = [0, 250, 1000] as const;
/** Same failure logged at most once in this window. */
const LOG_EVERY_MS = 10_000;

let current: MachineFeedItem[] = [];
const listeners = new Set<(items: MachineFeedItem[]) => void>();
/** The nearby bank machines the server pushes (`money.machines`); the latest set is kept until installMoney attaches. */
export const machineFeed = {
  receive(items: MachineFeedItem[]) {
    current = items;
    for (const listener of listeners) listener(items);
  },
  subscribe(listener: (items: MachineFeedItem[]) => void) {
    listeners.add(listener);
    if (current.length) listener(current);
    return () => { listeners.delete(listener); };
  },
};

type Limited = (message: string, error?: unknown, key?: string) => void;
/** Logs once per key (the message by default) per window, so a per-frame error cannot flood the log. */
function limited(log: Log, now: () => number): Limited {
  const last = new Map<string, number>();
  return (message, error, key = message) => {
    const at = now();
    if (at - (last.get(key) ?? -Infinity) < LOG_EVERY_MS) return;
    last.set(key, at);
    try { log(message, error); } catch { /* the log itself must not break the game */ }
  };
}

type Binding = {
  object: MachineObject; surface?: Surface; signature?: string;
  /** When to apply the last render's placements again (local ms, ascending). */
  reapply?: number[];
};

/**
 * Draws the server's machine screens on the drop points nearby and sends the
 * buttons clicked on them. `press` is `server.money.press.call`.
 */
/** Nobody uses the machine: a bank screen at rest, or a terminal at rest (lot 6). */
export const isIdle = (v: MachineView): boolean => v.screen === 'idle' || (v.screen === 'terminal' && v.terminal.kind === 'idle');
/** Server end of the face scan shown, bank or terminal; undefined when no scan is shown. */
export const scanEndsAt = (v: MachineView): number | undefined =>
  v.screen === 'scan' ? v.endsAt : v.screen === 'terminal' && v.terminal.kind === 'scan' ? v.terminal.endsAt : undefined;

/** The close view check runs about 5 times a second. */
const CLOSE_VIEW_FRAMES = 12;

export function installMoney(mp: MpClient, log: Log, d: {
  press(input: { machineId: string; button: Button; seq: number }): unknown;
  locale?: () => Locale;
  /** Lot 6: the close view of a terminal computer is on (the page draws « C Quitter »). */
  closeView?(on: boolean): void;
}) {
  const say = limited(log, Date.now);
  const info = (key: string, message: string) => say(`CyberRP: [money] ${message}`, undefined, key);
  /** Seeded from the clock: a reloaded client never reuses the seqs the server already saw. */
  let seq = Date.now();
  let items = new Map<string, MachineFeedItem>();
  const bound = new Map<string, Binding>();
  /** Local end of each scan, by machine and server `endsAt`. */
  const scans = new Map<string, { endsAt: number; end: number }>();
  let stopped = false;

  const playerAt = () => read(() => mp.game.GetPlayer()?.GetWorldPosition());
  const ink = createInk(mp, say, {
    press(machineId, button) {
      const item = items.get(machineId);
      // A screen someone else is using is only watched; anyone may start an idle one, or validate a
      // withdrawal (the server checks who pressed, see `money.withdrawScan`).
      const foreignValidate = item?.view.screen === 'amount' && item.view.op === 'withdraw' && button === 'validate';
      if (!item || (!isIdle(item.view) && !item.mine && !foreignValidate)) return;
      const input = { machineId, button, seq: ++seq };
      info(`press:${machineId}:${button}`, `press ${machineId} ${button} seq=${input.seq}`);
      const result = d.press(input);
      if (result instanceof Promise) result.catch(error => say('CyberRP: [money] press failed', error));
    },
    distance(machineId) {
      const m = items.get(machineId), p = playerAt();
      return m && p ? Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) : Infinity;
    },
    note: info,
  });
  const objects = createMachineObjects(mp, say, (key, at) => {
    if (key !== undefined) guarded('attach log', () => info(`object:${key}`, `object attached ${key}${at ? ` at ${xyz(at)}` : ''}`));
    guarded('attach', sync);
  });
  if (typeof mp.game.onInit === 'function') mp.game.onInit(() => ink.hook());

  function guarded(what: string, run: () => void) {
    if (stopped) return;
    try { run(); } catch (error) { say(`CyberRP: [money] ${what} failed`, error); }
  }
  /** `restore` = give the screen back to the game; skipped when its object is already gone. */
  function unbind(id: string, restore = true) {
    const b = bound.get(id);
    if (b?.surface) {
      if (restore) ink.restore(b.surface);
      ink.drop(b.surface);
      info(`release:${id}`, `screen given back to the game ${id}${restore ? '' : ' (object gone)'}`);
    }
    bound.delete(id);
    scans.delete(id);
  }

  /** Binds each machine to its object, (re)draws what changed, gives back the screens that left the feed. */
  function sync() {
    for (const id of [...bound.keys()]) if (!items.has(id)) unbind(id);
    const locale = d.locale?.() ?? 'fr';
    for (const item of items.values()) {
      let b = bound.get(item.id);
      if (b && !objects.alive(b.object)) { unbind(item.id, false); b = undefined; }
      if (!b) {
        const object = objects.find(item);
        if (!object) {
          const nearest = objects.nearest(item);
          info(`noobject:${item.id}`, `no object for ${item.id} at ${xyz(item)} (nearest ${nearest === undefined ? 'none' : `${nearest.toFixed(1)} m`})`);
          continue;
        }
        b = { object };
        bound.set(item.id, b);
      }
      if (b.surface && !ink.valid(b.surface, b.object.object)) {
        // Same root or not, the game's children get their own visibility back before a new attach records them.
        ink.restore(b.surface); ink.drop(b.surface); b.surface = undefined;
      }
      if (b.surface) ink.refresh(b.surface);
      if (!b.surface) {
        b.surface = ink.attach(item.id, b.object.object);
        b.signature = undefined;
        if (!b.surface) {
          const missing = read(() => b!.object.object.GetGameController()) ? 'root' : 'controller';
          info(`noscreen:${item.id}`, `no screen for ${item.id} (${missing} missing)`);
          continue;
        }
        const { x, y } = b.surface.size;
        info(`attach:${item.id}`, `screen attached ${item.id} (${b.object.key}, root ${x}x${y})`);
      }
      const signature = JSON.stringify([item.view, item.mine, locale]);
      if (signature !== b.signature) {
        b.signature = signature;
        ink.render(b.surface, layout(item.view, b.surface.size, locale));
        schedule(b);
        info(`render:${item.id}:${item.view.screen}`, `render ${item.id} ${item.view.screen}${item.mine ? ' (mine)' : ''}`);
      }
    }
  }

  function schedule(b: Binding) {
    const now = Date.now();
    b.reapply = REAPPLY_MS.map(ms => now + ms);
  }
  /** Applies again, once per due time, the placements of the screens rendered lately. */
  function reapply() {
    const now = Date.now();
    for (const b of bound.values()) {
      if (!b.surface || !b.reapply?.length || b.reapply[0]! > now) continue;
      while (b.reapply.length && b.reapply[0]! <= now) b.reapply.shift();
      ink.reapply(b.surface);
      const bad = ink.check(b.surface);
      if (bad.length) report(b, bad, 'after re-apply', 'reapply');
    }
  }
  /** `kind` keeps the after-re-apply and maintenance reports apart in the rate limit. */
  function report(b: Binding, bad: Mismatch[], when: string, kind: string) {
    const id = b.surface!.machineId;
    info(`mismatch:${id}:${kind}`, `screen health ${id} ${when}: ${bad.length} misplaced (${bad.slice(0, 4).map(m => m.what).join('; ')}${bad.length > 4 ? '; ...' : ''})`);
  }
  /**
   * Every frame: the widgets placed on earlier frames are read back; a misplaced one is placed again
   * with the next strategy (ink `settle`).
   */
  function settle() {
    for (const b of bound.values()) if (b.surface) ink.settle(b.surface);
  }
  /**
   * Health check of every shown screen, once per maintenance pass and only once its scheduled
   * re-applies are done: every widget is read back again, a misplaced one walks the placement strategies
   * again (bounded per render), then what is still wrong is logged. It creates no widget, except an
   * image standing in for a rectangle no strategy places.
   */
  function health() {
    for (const b of bound.values()) {
      if (!b.surface || b.reapply?.length) continue;
      ink.settle(b.surface, true);
      const bad = ink.check(b.surface);
      if (bad.length) report(b, bad, 'on maintenance', 'pass');
    }
  }

  /** The scan line of every scanning screen; the start comes from the server so everyone sees the same sweep. */
  function sweep() {
    const now = Date.now();
    for (const [id, b] of bound) {
      const item = items.get(id);
      const endsAt = item && scanEndsAt(item.view);
      if (!b.surface || endsAt === undefined) { scans.delete(id); continue; }
      let scan = scans.get(id);
      if (!scan || scan.endsAt !== endsAt) {
        // A clock too far from the server's: start the sweep now.
        const left = endsAt - now;
        scan = { endsAt, end: left >= 0 && left <= SCAN_MS ? endsAt : now + SCAN_MS };
        scans.set(id, scan);
      }
      // Past the end the line sweeps again until the server moves on.
      const progress = (1 - (scan.end - now) / SCAN_MS) % 1;
      ink.sweep(b.surface, progress < 0 ? 0 : progress);
    }
  }

  const unsubscribe = machineFeed.subscribe(list => {
    items = new Map(list.map(i => [i.id, i]));
    guarded('feed', sync);
  });
  const closeView = createCloseViewWatch({
    camera: () => read(() => {
      const transform = new mp.game.Transform();
      if (!mp.game.ScriptGameInstance.GetCameraSystem().GetActiveCameraWorldTransform(transform)) return undefined;
      const p = transform.position;
      return { x: p.x, y: p.y, z: p.z };
    }),
    player: () => { const p = playerAt(); return p ? { x: p.x, y: p.y, z: p.z } : undefined; },
    terminals: () => [...items.values()].filter(i => i.source === 'device').map(i => ({ x: i.x, y: i.y, z: i.z })),
    show: on => d.closeView?.(on),
    log: m => info('closeView', m),
  });
  let frame = 0;
  const timer = setInterval(() => {
    // First what earlier frames placed is read back, then the re-applies; before the sweep, as a
    // placement puts the scan line back at the top of its course.
    guarded('settle', settle);
    guarded('reapply', reapply);
    guarded('frame', sweep);
    if (++frame % MAINTENANCE_FRAMES === 0) {
      guarded('maintenance', sync);
      guarded('health', health);
    }
    if (frame % CLOSE_VIEW_FRAMES === 0) guarded('close view', closeView.tick);
  }, FRAME_MS);

  function stop() {
    if (stopped) return;
    clearInterval(timer);
    closeView.reset();
    unsubscribe();
    for (const id of [...bound.keys()]) guarded('restore', () => unbind(id));
    stopped = true;
  }
  mp.events.on('resourceStop', stop);

  return {
    stop,
    /** The world computer within `max` m of `at`, if one is attached. */
    computerNear: (at: { x: number; y: number; z: number }, max: number) => objects.closest(at, max, 'Computer'),
  };
}

/** Never throws: a game vector may hold something else than numbers. */
const xyz = (p: { x: number; y: number; z: number }) => [p.x, p.y, p.z].map(n => Number(n).toFixed(1)).join(',');

function read<T>(fn: () => T): T | undefined {
  try { return fn(); } catch { return undefined; }
}
