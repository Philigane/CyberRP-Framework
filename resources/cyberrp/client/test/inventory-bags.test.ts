import { describe, expect, it, vi } from 'vitest';
import { createBags, type BagAdapter } from '../src/inventory/bags';
import type { GroundPile } from '../../server/src/inventory/schemas';

const pile = (id: number, ...items: [string, number][]): GroundPile => ({
  id, x: id, y: 0, z: 0, dimension: 0,
  items: items.map(([item, quantity]) => ({ item, quantity, quality: null, parts: [], metadata: null })),
});

function fake(failing = new Set<number>()) {
  const calls: string[] = [];
  const adapter: BagAdapter<string> = {
    show: p => { calls.push('show ' + p.id); return failing.has(p.id) ? undefined : 'h' + p.id; },
    update: (h, p) => { calls.push('update ' + p.id); return h; },
    hide: h => { calls.push('hide ' + h); },
    entityOf: h => 'e' + h,
  };
  return { adapter, calls, failing };
}

describe('createBags', () => {
  it('the not-shown-yet log carries the adapter description', () => {
    const { adapter } = fake(new Set([1]));
    const log = vi.fn();
    createBags({ ...adapter, describe: () => 'tracked=2 nearest=3.50' }, log).receive([pile(1, ['Items.a', 1])]);
    expect(log).toHaveBeenCalledWith('CyberRP: ground bag 1 not shown yet (tracked=2 nearest=3.50)');
  });

  it('receive shows new piles and hides gone ones', () => {
    const { adapter, calls } = fake();
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1]), pile(2, ['Items.b', 1])]);
    bags.receive([pile(2, ['Items.b', 1])]);
    expect(calls).toEqual(['show 1', 'show 2', 'hide h1']);
  });

  it('receive updates only piles whose items changed', () => {
    const { adapter, calls } = fake();
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1]), pile(2, ['Items.b', 1])]);
    calls.length = 0;
    bags.receive([pile(1, ['Items.a', 1]), pile(2, ['Items.b', 3])]);
    expect(calls).toEqual(['update 2']);
  });

  it('a failed show is logged and retried on the next receive', () => {
    const { adapter, calls, failing } = fake(new Set([1]));
    const log = vi.fn();
    const bags = createBags(adapter, log);
    bags.receive([pile(1, ['Items.a', 1])]);
    expect(log).toHaveBeenCalledTimes(1);
    failing.clear();
    bags.receive([pile(1, ['Items.a', 1])]);
    expect(calls).toEqual(['show 1', 'show 1']);
    expect(bags.pileOf('eh1')?.id).toBe(1);
  });

  it('retry shows a pending pile once its bag is there', () => {
    const { adapter, calls, failing } = fake(new Set([1]));
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1])]);
    failing.clear();
    bags.retry();
    expect(calls).toEqual(['show 1', 'show 1']);
    expect(bags.pileOf('eh1')).toBeDefined();
    bags.retry();
    expect(calls).toHaveLength(2);
  });

  it('pileOf finds the pile by entity', () => {
    const { adapter } = fake();
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1]), pile(2, ['Items.b', 1])]);
    expect(bags.pileOf('eh2')?.id).toBe(2);
    expect(bags.pileOf('nope')).toBeUndefined();
    bags.receive([pile(1, ['Items.a', 1])]);
    expect(bags.pileOf('eh2')).toBeUndefined();
  });

  it('rebuild calls update with the last pile', () => {
    const { adapter, calls } = fake();
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1])]);
    bags.rebuild(1);
    expect(calls).toEqual(['show 1', 'update 1']);
  });

  it('clear hides everything', () => {
    const { adapter, calls } = fake();
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1]), pile(2, ['Items.b', 1])]);
    bags.clear();
    expect(calls.slice(2)).toEqual(['hide h1', 'hide h2']);
    expect(bags.pileOf('eh1')).toBeUndefined();
    bags.retry();
    expect(calls).toHaveLength(4);
  });
});

describe('createBags resilience', () => {
  it('a show that throws is logged and retried on the next receive', () => {
    let boom = true;
    const shown: string[] = [];
    const adapter: BagAdapter<string> = {
      show: p => { if (boom) throw new Error('x'); shown.push('show ' + p.id); return 'h' + p.id; },
      update: h => h, hide: () => {}, entityOf: h => 'e' + h,
    };
    const log = vi.fn();
    const bags = createBags(adapter, log);
    bags.receive([pile(1, ['Items.a', 1])]);
    expect(log).toHaveBeenCalled();
    boom = false;
    bags.receive([pile(1, ['Items.a', 1])]);
    expect(shown).toEqual(['show 1']);
  });

  it('an update that throws puts the pile back to a fresh show', () => {
    const calls: string[] = [];
    let boom = true;
    const adapter: BagAdapter<string> = {
      show: p => { calls.push('show ' + p.id); return 'h' + p.id; },
      update: (h, p) => { calls.push('update ' + p.id); if (boom) throw new Error('x'); return h; },
      hide: () => {}, entityOf: h => 'e' + h,
    };
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1])]);
    bags.receive([pile(1, ['Items.a', 2])]);
    boom = false;
    bags.retry();
    expect(calls).toEqual(['show 1', 'update 1', 'show 1']);
  });

  it('a bag that detaches and attaches again is filled again', () => {
    const calls: string[] = [];
    let generation = 1;
    const adapter: BagAdapter<number> = {
      show: p => { calls.push('show ' + p.id); return generation; },
      update: h => h, hide: () => {}, entityOf: () => 'e',
      alive: h => h === generation,
    };
    const bags = createBags(adapter, vi.fn());
    bags.receive([pile(1, ['Items.a', 1])]);
    bags.retry();
    expect(calls).toEqual(['show 1']);
    generation = 2;
    bags.retry();
    expect(calls).toEqual(['show 1', 'show 1']);
  });
});
