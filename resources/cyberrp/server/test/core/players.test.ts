import { describe, expect, it, vi } from 'vitest';
import { CyberRPStaleHandle } from '@cyberrp/sdk/errors';
import type { Db, ExtensionDef } from '@cyberrp/sdk/types';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import type { PlayerState } from '../../src/core/rp-player';

function makeState(id: number, characterId = id * 10): PlayerState {
  return {
    mpPlayerId: id,
    accountId: 1,
    character: {
      id: characterId,
      accountId: 1,
      firstname: 'John',
      lastname: 'Doe',
      birthdate: '1990-01-01',
      sex: 'male',
      description: '',
      position: { x: 0, y: 0, z: 0 },
      yaw: 0,
      metadata: {},
    },
    locale: 'fr',
    ext: {},
    valid: true,
  };
}

function makeDeps() {
  return {
    getMpPosition: vi.fn(() => ({ x: 1, y: 2, z: 3 })),
    teleport: vi.fn(),
    kick: vi.fn(),
    save: vi.fn(async () => {}),
  };
}

const fakeDb = (): Db => {
  const db: Db = {
    query: async () => [],
    execute: async () => ({ affectedRows: 0, insertId: 0 }),
    transaction: async (fn) => fn(db),
  };
  return db;
};

describe('RPPlayer', () => {
  it('delegates to deps while valid', () => {
    const deps = makeDeps();
    const p = new PlayerRegistry(deps).add(makeState(1));
    expect(p.name).toBe('John Doe');
    expect(p.getPosition()).toEqual({ x: 1, y: 2, z: 3 });
    p.setPosition({ x: 5, y: 6, z: 7 }, 90);
    expect(deps.teleport).toHaveBeenCalledWith(1, { x: 5, y: 6, z: 7 }, 90);
    p.meta.set('k', 1);
    expect(p.meta.get('k')).toBe(1);
  });

  it('a stale RPPlayer throws CyberRPStaleHandle on every method', () => {
    const reg = new PlayerRegistry(makeDeps());
    const p = reg.add(makeState(1));
    reg.remove(1);
    expect(p.isValid()).toBe(false);
    expect(reg.get(1)).toBeUndefined();
    const calls: Array<() => unknown> = [
      () => p.getPosition(),
      () => p.setPosition({ x: 0, y: 0, z: 0 }),
      () => p.meta.get('k'),
      () => p.meta.set('k', 1),
      () => p.ext,
      () => p.save(),
      () => p.kick('x'),
    ];
    for (const c of calls) expect(c).toThrow(CyberRPStaleHandle);
  });

  it('adding over an existing id invalidates the previous handle', () => {
    const reg = new PlayerRegistry(makeDeps());
    const first = reg.add(makeState(1));
    const second = reg.add(makeState(1, 99));
    expect(first.isValid()).toBe(false);
    expect(second.isValid()).toBe(true);
    expect(reg.get(1)).toBe(second);
  });

  it('registry looks up, lists and invalidates all', () => {
    const reg = new PlayerRegistry(makeDeps());
    const a = reg.add(makeState(1));
    const b = reg.add(makeState(2));
    expect(reg.all()).toHaveLength(2);
    expect(reg.byCharacterId(20)).toBe(b);
    reg.invalidateAll();
    expect(a.isValid()).toBe(false);
    expect(b.isValid()).toBe(false);
    expect(reg.all()).toHaveLength(0);
  });
});

describe('ExtensionRegistry', () => {
  const def = (
    over: Partial<ExtensionDef<number>> = {},
  ): ExtensionDef<number> => ({
    name: 'money',
    load: vi.fn(async () => 42),
    save: vi.fn(async () => {}),
    ...over,
  });

  it('an extension registered late is loaded for already loaded players', async () => {
    const players = new PlayerRegistry(makeDeps());
    const s = makeState(1);
    players.add(s);
    const ext = new ExtensionRegistry({
      db: fakeDb(),
      players: () => players.states(),
    });
    await ext.register(def() as ExtensionDef, 'res');
    expect(s.ext.money).toEqual({ ok: true, data: 42 });
    expect(players.get(1)!.ext.money).toBe(42);
  });

  it('unregisterOwner saves then removes the owner extensions', async () => {
    const players = new PlayerRegistry(makeDeps());
    const s = makeState(1);
    players.add(s);
    const ext = new ExtensionRegistry({
      db: fakeDb(),
      players: () => players.states(),
    });
    const d = def();
    await ext.register(d as ExtensionDef, 'res');
    await ext.unregisterOwner('res');
    expect(d.save).toHaveBeenCalledWith(10, 42, expect.anything());
    expect(s.ext.money).toBeUndefined();
    expect(Object.keys(await ext.loadAll(10))).toEqual([]);
  });

  it('a failing extension load does not block the player and skips its save', async () => {
    const log = vi.fn();
    const ext = new ExtensionRegistry({ db: fakeDb(), players: () => [], log });
    const bad = def({
      load: async () => {
        throw new Error('nope');
      },
    });
    await ext.register(bad as ExtensionDef, 'res');
    const loaded = await ext.loadAll(10);
    expect(loaded.money).toEqual({ ok: false, data: undefined });
    await ext.saveAll(10, loaded, fakeDb());
    expect(bad.save).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  it('saveAll saves ok extensions and rejects duplicate names', async () => {
    const ext = new ExtensionRegistry({ db: fakeDb(), players: () => [] });
    const d = def();
    await ext.register(d as ExtensionDef, 'res');
    await expect(ext.register(def() as ExtensionDef, 'other')).rejects.toThrow(
      /already/,
    );
    await ext.saveAll(10, await ext.loadAll(10), fakeDb());
    expect(d.save).toHaveBeenCalledTimes(1);
  });
});
