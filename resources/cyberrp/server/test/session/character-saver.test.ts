import { describe, expect, it, vi } from 'vitest';
import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { CharacterSaver } from '../../src/core/character-saver';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { fakeDb, makeCharacter } from './harness';

function build(opts: { failFirst?: boolean } = {}) {
  const db = fakeDb();
  const events: string[] = [];
  const emitter = new Emitter<CyberRPEvents>(() => {});
  const players = new PlayerRegistry({
    getMpPosition: () => ({ x: 0, y: 0, z: 0 }),
    teleport: vi.fn(),
    kick: vi.fn(),
    save: async () => {},
  });
  const extensions = new ExtensionRegistry({
    db,
    players: () => players.states(),
  });
  const state = {
    mpPlayerId: 1,
    accountId: 1,
    character: makeCharacter(10),
    locale: 'fr' as const,
    ext: {},
    valid: true,
  };
  players.add(state);

  let active = 0;
  let maxActive = 0;
  let calls = 0;
  const written: string[] = [];
  const gates: Array<() => void> = [];
  const saver = new CharacterSaver({
    db,
    players,
    extensions,
    emitter,
    saveCharacterState: async (_tx, _id, _pos, _yaw, metadata) => {
      calls++;
      const n = calls;
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise<void>((r) => gates.push(r));
      active--;
      if (opts.failFirst && n === 1) throw new Error('boom');
      written.push(JSON.stringify(metadata));
    },
  });
  emitter.on('characterSaving', () => events.push('saving'));
  return {
    saver,
    state,
    written,
    gates,
    events,
    maxActive: () => maxActive,
    players,
  };
}

describe('CharacterSaver', () => {
  it('retains a confirmed rescue point when the runtime position is still zero', async () => {
    const { saver, state, gates } = build();
    const rescue = saver.save(1, { x: 10, y: 20, z: 30, yaw: 90 });
    const disconnect = saver.save(1);
    await vi.waitFor(() => expect(gates).toHaveLength(1));
    gates[0]!();
    await rescue;
    await vi.waitFor(() => expect(gates).toHaveLength(2));
    gates[1]!();
    await disconnect;
    expect(state.character.position).toEqual({ x: 10, y: 20, z: 30 });
    expect(state.character.yaw).toBe(90);
  });

  it('keeps the last known position when a disconnect reports zero coordinates', async () => {
    const t = build();
    const original = { ...t.state.character.position };
    const pending = t.saver.save(1);
    await vi.waitFor(() => expect(t.gates).toHaveLength(1));
    t.gates[0]!();
    await pending;
    expect(t.state.character.position).toEqual(original);
  });

  it('characterSaver serializes saves of one character, the second writing the latest state', async () => {
    const t = build();
    t.state.character.metadata = { v: 1 };
    const first = t.saver.save(1);
    await vi.waitFor(() => expect(t.gates).toHaveLength(1));
    t.state.character.metadata = { v: 2 };
    const second = t.saver.save(1);
    await Promise.resolve();
    expect(t.gates).toHaveLength(1); // the second has not started
    t.gates[0]!();
    await first;
    await vi.waitFor(() => expect(t.gates).toHaveLength(2));
    t.gates[1]!();
    await second;
    expect(t.maxActive()).toBe(1);
    expect(t.written).toEqual(['{"v":1}', '{"v":2}']);
    expect(t.events).toEqual(['saving', 'saving']);
  });

  it('a failed save does not block the next one and idle() waits for the queue', async () => {
    const t = build({ failFirst: true });
    const firstResult = t.saver.save(1).catch((e: Error) => e.message);
    await vi.waitFor(() => expect(t.gates).toHaveLength(1));
    const second = t.saver.save(1);
    const idle = t.saver.idle();
    t.gates[0]!();
    expect(await firstResult).toBe('boom');
    await vi.waitFor(() => expect(t.gates).toHaveLength(2));
    t.gates[1]!();
    await second;
    await idle;
    expect(t.written).toHaveLength(1);
  });

  it('skips unknown or invalidated players', async () => {
    const t = build();
    await t.saver.save(99);
    t.players.remove(1);
    await t.saver.save(1);
    expect(t.gates).toHaveLength(0);
  });

  it.each([
    ['throws (the game entity is gone)', () => { throw new Error('entity gone'); }],
    ['is not a finite number', () => Number.NaN],
  ])('keeps the last known yaw when the game yaw %s', async (_what, getYaw) => {
    const db = fakeDb();
    const players = new PlayerRegistry({
      getMpPosition: () => ({ x: 0, y: 0, z: 0 }),
      teleport: vi.fn(),
      kick: vi.fn(),
      save: async () => {},
    });
    const character = makeCharacter(10);
    players.add({ mpPlayerId: 1, accountId: 1, character, locale: 'fr', ext: {}, valid: true });
    const yaws: number[] = [];
    const saver = new CharacterSaver({
      db,
      players,
      extensions: new ExtensionRegistry({ db, players: () => players.states() }),
      emitter: new Emitter<CyberRPEvents>(() => {}),
      getYaw,
      saveCharacterState: async (_tx, _id, _pos, yaw) => {
        yaws.push(yaw);
      },
    });
    await saver.save(1);
    expect(yaws).toEqual([90]);
  });
});


it('an inventory drain failure does not stop the rest of the character save', async () => {
  const db = fakeDb();
  const players = new PlayerRegistry({ getMpPosition: () => ({ x: 10, y: 20, z: 30 }),
    teleport: vi.fn(), kick: vi.fn(), save: async () => {} });
  const extensions = new ExtensionRegistry({ db, players: () => players.states() });
  const extensionSave = vi.fn(async () => {});
  await extensions.register({ name: 'other', load: async () => ({ value: 7 }), save: extensionSave }, 'test');
  const character = makeCharacter(10, 1, { metadata: { saved: true } });
  players.add({ mpPlayerId: 1, accountId: 1, character, locale: 'en', valid: true,
    ext: await extensions.loadAll(10) });
  const persist = vi.fn(async () => {});
  const error = new Error('inventory offline');
  const drainInventory = vi.fn(async () => { throw error; });
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const saver = new CharacterSaver({ db, players, extensions,
      emitter: new Emitter<CyberRPEvents>(), drainInventory, saveCharacterState: persist, getYaw: () => 45 });
    await expect(saver.save(1)).resolves.toBeUndefined();
    expect(drainInventory).toHaveBeenCalledWith(10);
    expect(persist).toHaveBeenCalledExactlyOnceWith(db, 10, { x: 10, y: 20, z: 30 }, 45, { saved: true });
    expect(extensionSave).toHaveBeenCalledExactlyOnceWith(10, { value: 7 }, db);
    expect(character.position).toEqual({ x: 10, y: 20, z: 30 });
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/inventory/i), error);
  } finally { log.mockRestore(); }
});
