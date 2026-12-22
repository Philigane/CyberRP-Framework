import type { MpClient } from '@cybermp/client-types';

/**
 * Game classes whose attached objects can carry a bank machine screen. Placed
 * machines will add their class here once their in-game screen is validated.
 * `Computer`: world computers used as organisation and agency terminals (lot 6).
 */
export const MACHINE_CLASSES = ['DropPoint', 'Computer'] as const;
/** An object is a machine's when it stands this close (metres) to the machine's position. */
export const MATCH_DISTANCE = 1;

type Log = (message: string, error?: unknown) => void;
type Position = { x: number; y: number; z: number };
/** `key` and `at` are missing when a hook from an older load of the resource calls (same JS realm). */
type OnAttached = (key?: string, at?: Position) => void;
/** An attached game object; `attach` tells apart two attachments of one entity. */
export interface MachineObject { key: string; object: any; attach: number }

type Tracker = {
  /** `cls` is missing for objects an older load of the resource recorded. */
  objects: Map<string, { object: any; attach: number; cls?: string }>;
  onAttached: OnAttached | undefined;
  seq: number;
};
type Session = typeof globalThis & { __cyberrpMoneyObjects?: Tracker };
const session = globalThis as Session;

/**
 * Follows the attached machine objects of the world and finds the one of a
 * machine by position. The hooks cannot be uninstalled: installed once per JS
 * realm, they share one tracker that a reloaded resource takes over.
 */
export function createMachineObjects(mp: MpClient, log: Log, onAttached: OnAttached) {
  const tracker: Tracker = session.__cyberrpMoneyObjects ?? { objects: new Map(), onAttached: undefined, seq: 0 };
  tracker.onAttached = onAttached;
  if (!session.__cyberrpMoneyObjects) {
    session.__cyberrpMoneyObjects = tracker;
    const game = mp.game as unknown as Record<'observeAfter', (c: string, m: string, cb: (self: any) => void) => void>;
    const hook = (cls: string, method: string, body: (self: any) => void) => {
      try {
        game.observeAfter.call(mp.game, cls, method, (self: any) => {
          try { body(self); } catch (e) { log(`CyberRP: [money] ${cls}.${method} hook failed`, e); }
        });
      } catch (e) { log(`CyberRP: [money] ${cls}.${method} hook not installed`, e); }
    };
    for (const cls of MACHINE_CLASSES) {
      hook(cls, 'OnGameAttached', self => {
        const key = String(self.GetEntityID().hash);
        tracker.objects.set(key, { object: self, attach: ++tracker.seq, cls });
        let at: Position | undefined;
        try { at = self.GetWorldPosition() as Position; } catch { at = undefined; }
        tracker.onAttached?.(key, at);
      });
      // No OnDetach hook: `self` is already invalid there. `alive` drops objects that no longer resolve.
    }
  }
  /** Position of an attached object; one that no longer resolves is forgotten. */
  const positionOf = (key: string, object: any): Position | undefined => {
    try { return object.GetWorldPosition() as Position; } catch { tracker.objects.delete(key); return undefined; }
  };
  return {
    /** The attached object nearest to `at`, within MATCH_DISTANCE. */
    find(at: Position): MachineObject | undefined {
      let best: (MachineObject & { distance: number }) | undefined;
      for (const [key, entry] of [...tracker.objects]) {
        const p = positionOf(key, entry.object);
        if (!p) continue;
        const distance = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z);
        if (distance <= MATCH_DISTANCE && (!best || distance < best.distance)) best = { key, ...entry, distance };
      }
      return best && { key: best.key, object: best.object, attach: best.attach };
    },
    /** Position of the nearest attached object of class `cls` within `max` m (lot 6: the computer an admin makes a terminal). */
    closest(at: Position, max: number, cls: string): Position | undefined {
      let best: { p: Position; distance: number } | undefined;
      for (const [key, entry] of [...tracker.objects]) {
        if (entry.cls !== undefined && entry.cls !== cls) continue;
        const p = positionOf(key, entry.object);
        if (!p) continue;
        const distance = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z);
        if (distance <= max && (!best || distance < best.distance)) best = { p: { x: p.x, y: p.y, z: p.z }, distance };
      }
      return best?.p;
    },
    /** Distance (m) to the nearest attached object, any distance; undefined when none is attached. */
    nearest(at: Position): number | undefined {
      let best: number | undefined;
      for (const [key, entry] of [...tracker.objects]) {
        const p = positionOf(key, entry.object);
        if (!p) continue;
        const distance = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z);
        if (best === undefined || distance < best) best = distance;
      }
      return best;
    },
    /** False once the object detached or attached again. */
    alive(o: MachineObject): boolean {
      const now = tracker.objects.get(o.key);
      return !!now && now.object === o.object && now.attach === o.attach && positionOf(o.key, o.object) !== undefined;
    },
  };
}
export type MachineObjects = ReturnType<typeof createMachineObjects>;
