import type { DoorState, DoorView } from '../../../shared/doors';

export interface Observed {
  locked: boolean;
  on: boolean;
  authOn: boolean;
  open?: boolean;
}

export function createDoorSync<H>(deps: {
  find(hash: string): H | undefined;
  read(handle: H): Observed | undefined;
  apply(handle: H, state: DoorState): string[];
  now(): number;
  log(message: string, error?: unknown): void;
}) {
  let views = new Map<string, DoorView>();
  let nextError = 0;
  return {
    set(items: DoorView[]) {
      views = new Map(items.map((item) => [item.hash, item]));
    },
    wanted: (hash: string) => views.get(hash),
    tick(pos: DoorView['position'] & { dimension?: number }, radius = 60) {
      if ((pos.dimension ?? 0) !== 0) return;
      for (const { hash, state, position: p } of views.values()) {
        if (Math.hypot(pos.x - p.x, pos.y - p.y, pos.z - p.z) > radius) continue;
        try {
          const handle = deps.find(hash);
          if (!handle) continue;
          const actual = deps.read(handle);
          if (!actual) continue;
          const closed = state === 'closed';
          if (
            actual.locked !== closed ||
            actual.authOn !== closed ||
            actual.on === closed ||
            (closed && actual.open)
          )
            deps.apply(handle, state);
        } catch (error) {
          if (deps.now() >= nextError) {
            deps.log('CyberRP: door sync failed ' + hash, error);
            nextError = deps.now() + 30000;
          }
        }
      }
    },
  };
}
