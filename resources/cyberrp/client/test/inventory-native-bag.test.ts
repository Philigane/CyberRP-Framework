import { describe, expect, it, vi } from 'vitest';
import { createNativeBags } from '../src/inventory/native-bag';
import type { GroundPile } from '../../server/src/inventory/schemas';

const pile = (id: number, x: number, ...items: [string, number][]): GroundPile => ({
  id, x, y: 0, z: 0, dimension: 0,
  items: items.map(([item, quantity]) => ({ item, quantity, quality: null, parts: [], metadata: null })),
});

function world() {
  const hooks = new Map<string, (self: any) => void>();
  const store = new Map<any, Map<string, number>>();
  const state = { failGive: false };
  const game: any = {
    observeAfter: (_c: string, m: string, cb: (self: any) => void) => { hooks.set(m, cb); },
    observeBefore: (_c: string, m: string, cb: (self: any) => void) => { hooks.set(m, cb); },
    gameItemID: { FromTDBID: (r: string) => r },
    ScriptGameInstance: { GetTransactionSystem: () => ({
      GetItemQuantity: (o: any, id: string) => store.get(o)?.get(id) ?? 0,
      GiveItem: (o: any, id: string, n: number) => {
        if (state.failGive) { state.failGive = false; throw new Error('boom'); }
        const m = store.get(o)!; m.set(id, (m.get(id) ?? 0) + n);
      },
      RemoveItem: (o: any, id: string, n: number) => { const m = store.get(o)!; m.set(id, (m.get(id) ?? 0) - n); },
    }) },
  };
  const bag = (entity: string, x: number) => {
    const object = { GetEntityID: () => ({ hash: entity }), GetWorldPosition: () => ({ x, y: 0, z: 0 }) };
    store.set(object, new Map());
    return object;
  };
  const attach = (object: any) => hooks.get('OnGameAttached')!(object);
  return { game, store, state, bag, attach, hooks };
}

describe('native bag adapter', () => {
  it('still reports the attachment when the diagnostic log throws', () => {
    delete (globalThis as any).__cyberrpGroundBagHooks;
    const w = world();
    const onAttached = vi.fn();
    createNativeBags({ game: w.game } as any, (m: string) => { if (m.includes('attached')) throw new Error('log down'); }, onAttached);
    w.attach(w.bag('9', 0));
    expect(onAttached).toHaveBeenCalled();
  });

  it('gives only the missing quantity after a partial failure, and rebuild restores a local removal', () => {
    delete (globalThis as any).__cyberrpGroundBagHooks;
    const w = world();
    const onAttached = vi.fn();
    const a = createNativeBags({ game: w.game } as any, vi.fn(), onAttached);
    const object = w.bag('1', 0);
    w.attach(object);
    expect(onAttached).toHaveBeenCalled();
    const p = pile(1, 0, ['Items.a', 2], ['Items.b', 1]);
    w.state.failGive = false;
    // first record gets in, the second give throws
    const real = w.game.ScriptGameInstance.GetTransactionSystem;
    let calls = 0;
    w.game.ScriptGameInstance.GetTransactionSystem = () => {
      const t = real();
      return { ...t, GiveItem: (...args: any[]) => { if (++calls === 2) throw new Error('boom'); return t.GiveItem(...args); } };
    };
    expect(() => a.show(p)).toThrow();
    w.game.ScriptGameInstance.GetTransactionSystem = real;
    const handle = a.show(p)!;
    expect(w.store.get(object)!.get('Items.a')).toBe(2);
    expect(w.store.get(object)!.get('Items.b')).toBe(1);
    // the game removes one locally (F); rebuild/update restores it
    w.store.get(object)!.set('Items.a', 0);
    a.update(handle, p);
    expect(w.store.get(object)!.get('Items.a')).toBe(2);
    a.update(handle, pile(1, 0, ['Items.a', 1]));
    expect(w.store.get(object)!.get('Items.a')).toBe(1);
    expect(w.store.get(object)!.get('Items.b')).toBe(0);
  });

  it('does not bind a bag that belongs to another pile, and reports a re-attached bag as not alive', () => {
    delete (globalThis as any).__cyberrpGroundBagHooks;
    const w = world();
    const a = createNativeBags({ game: w.game } as any, vi.fn(), vi.fn());
    const object = w.bag('1', 0);
    w.attach(object);
    const first = a.show(pile(1, 0, ['Items.a', 1]))!;
    expect(a.show(pile(2, 0.1, ['Items.a', 1]))).toBeUndefined();
    expect(a.alive!(first)).toBe(true);
    w.attach(object);
    expect(a.alive!(first)).toBe(false);
  });
});

describe('native bag adapter detach', () => {
  it('a same object attached again after detaching is not alive and gets refilled', async () => {
    delete (globalThis as any).__cyberrpGroundBagHooks;
    const { createBags } = await import('../src/inventory/bags');
    const w = world();
    let bags: ReturnType<typeof createBags<any>>;
    const a = createNativeBags({ game: w.game } as any, vi.fn(), () => bags.retry());
    bags = createBags(a, vi.fn());
    const object = w.bag('1', 0);
    w.attach(object);
    const p = pile(1, 0, ['Items.a', 2]);
    bags.receive([p]);
    const handle = a.show(p)!;
    expect(a.alive!(handle)).toBe(true);
    w.store.set(object, new Map());
    w.attach(object);
    expect(a.alive!(handle)).toBe(false);
    expect(w.store.get(object)!.get('Items.a')).toBe(2);
  });
});

it('keeps the RP shortcut out of native game records while showing its garments', () => {
  delete (globalThis as any).__cyberrpGroundBagHooks;
  const w = world();
  const adapter = createNativeBags({ game: w.game } as any, vi.fn(), vi.fn());
  const bag = w.bag('1', 0);
  w.attach(bag);
  adapter.show(pile(1, 0, ['cyberrp:outfit', 1], ['Items.Jacket_Test', 1]));
  expect([...w.store.get(bag)!.keys()]).toEqual(['Items.Jacket_Test']);
});
