import { clone } from '../inventory/clone';
import type { Mirror } from '../../../server/src/inventory/mirror';
import { describeError } from '@cyberrp/sdk/describe-error';
import type { GroundPile } from '../../../server/src/inventory/schemas';
import { callWithRetry } from './retry';
import { server } from './server';
/** The ground bags subscribe here; the latest nearby piles are kept until they attach. */
let currentPiles: GroundPile[] = [];
const pileListeners = new Set<(piles: GroundPile[]) => void>();
/** The server asks for the game's effect of a consumable it just took (default use). */
const useListeners = new Set<(item: string) => void>();
export const inventoryUse = {
  receive(item: string) { for (const listener of useListeners) listener(item); },
  subscribe(listener: (item: string) => void) {
    useListeners.add(listener);
    return () => { useListeners.delete(listener); };
  },
};
export const groundPiles = {
  receive(piles: GroundPile[]) {
    currentPiles = piles;
    for (const listener of pileListeners) listener(piles);
  },
  subscribe(listener: (piles: GroundPile[]) => void) {
    pileListeners.add(listener);
    if (currentPiles.length) listener(currentPiles);
    return () => { pileListeners.delete(listener); };
  },
};
let current: Mirror | undefined;
let generation = 0;
const listeners = new Set<(mirror: Mirror) => void>();
/** Task 9's game adapter subscribes here; retain the latest snapshot until it attaches. */
export const inventoryMirror = {
  receive(mirror: Mirror) {
    if (current && mirror.spawnId < current.spawnId) return;
    current = clone(mirror);
    for (const listener of listeners) listener(clone(current));
  },
  subscribe(listener: (mirror: Mirror) => void) {
    listeners.add(listener);
    if (current) listener(clone(current));
    return () => { listeners.delete(listener); };
  },
  async ready() {
    const request = ++generation;
    try {
      const mirror = await callWithRetry(() => server.inventory.ready.call(), {
        stale: () => request !== generation,
        onRetry: (retry, delay, error) =>
          console.error(`[inventory] ready retry ${retry} in ${delay} ms: ${describeError(error)}`),
      });
      if (request === generation) inventoryMirror.receive(mirror);
    } catch (error) { console.error('[inventory] ready failed: ' + describeError(error)); }
  },
  clear() { generation++; current = undefined; },
};
