import { describe, expect, it, vi } from 'vitest';
import { createWriteQueue } from '../../src/inventory/write-queue';
import { loadInventory } from '../../src/inventory/repo';
import { makeConfig } from '../session/harness';
import { deferred, entry, fakeDb } from './fake-db';

describe('inventory write queue', () => {
  it('writes of one character run in order', async () => {
    const { db, calls, state } = fakeDb();
    const gate = deferred();
    const started = deferred();
    state.beforeExecute = async () => { started.resolve(); await gate.promise; };
    const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
    const first = queue.enqueue([{ characterId: 1, ops: [{ kind: 'insert', entry: entry() }] }]);
    await started.promise;
    const second = queue.enqueue([{ characterId: 1, ops: [{ kind: 'update', id: -1, quantity: 8 }] }]);
    expect(state.transactions).toBe(1);
    gate.resolve();
    await Promise.all([first, second]);
    expect(calls[1].params).toEqual([8, 100, 1]);
  });
  it('a two-character write is one transaction', async () => {
    const { db, state } = fakeDb();
    const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
    await queue.enqueue([
      { characterId: 1, ops: [{ kind: 'delete', id: 10 }] },
      { characterId: 2, ops: [{ kind: 'insert', entry: entry() }] },
    ]);
    expect(state.transactions).toBe(1);
  });
  it('failed write retries then calls onFatal after writeRetries', async () => {
    const { db, state } = fakeDb();
    const error = new Error('offline');
    state.beforeExecute = async () => { throw error; };
    const onFatal = vi.fn();
    const queue = createWriteQueue({ db, retries: 3, onFatal });
    await expect(queue.enqueue([{ characterId: 1, ops: [{ kind: 'delete', id: 10 }] }])).rejects.toThrow('offline');
    expect(state.transactions).toBe(3);
    expect(onFatal).toHaveBeenCalledExactlyOnceWith(1, error);
    await expect(queue.drain(1)).rejects.toThrow('offline');
    await expect(queue.enqueue([{ characterId: 1, ops: [{ kind: 'delete', id: 11 }] }])).rejects.toThrow('offline');
    expect(state.transactions).toBe(3);
  });
  it('temp ids are replaced by insertId', async () => {
    const { db, calls } = fakeDb();
    const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
    expect(await queue.enqueue([{ characterId: 1, ops: [
      { kind: 'insert', entry: entry() }, { kind: 'patch', id: -1, worn: true },
    ] }])).toEqual(new Map([[-1, 100]]));
    expect(calls[1].params).toEqual([1, 100, 1]);
  });
  it('load waits for the pending queue of the same character', async () => {
    const { db, calls, state } = fakeDb();
    const gate = deferred();
    const started = deferred();
    state.beforeExecute = async () => { started.resolve(); await gate.promise; };
    const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
    const pending = queue.enqueue([{ characterId: 1, ops: [{ kind: 'insert', entry: entry() }] }]);
    await started.promise;
    const loaded = (async () => { await queue.drain(1); return loadInventory(db, 1); })();
    expect(calls.some(c => c.sql.startsWith('SELECT'))).toBe(false);
    gate.resolve();
    await pending;
    await loaded;
    expect(calls.filter(c => c.sql.startsWith('SELECT'))).toHaveLength(2);
  });
  it('waits for both characters while unrelated writes can proceed', async () => {
    const { db, state } = fakeDb();
    const gate = deferred();
    const started = deferred();
    let first = true;
    state.beforeExecute = async () => { if (first) { first = false; started.resolve(); await gate.promise; } };
    const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
    const one = queue.enqueue([{ characterId: 1, ops: [{ kind: 'delete', id: 1 }] }]);
    await started.promise;
    const both = queue.enqueue([{ characterId: 2, ops: [{ kind: 'delete', id: 2 }] }, { characterId: 1, ops: [] }]);
    const two = queue.enqueue([{ characterId: 2, ops: [{ kind: 'delete', id: 3 }] }]);
    await queue.enqueue([{ characterId: 3, ops: [{ kind: 'delete', id: 4 }] }]);
    expect(state.transactions).toBe(2);
    gate.resolve();
    await Promise.all([one, both, two]);
    expect(state.transactions).toBe(4);
  });
  it('retries the entire transaction without retaining rolled-back ids', async () => {
    const { db, state, calls } = fakeDb();
    let count = 0;
    state.beforeExecute = async () => { if (++count === 2) throw new Error('retry'); };
    const onFatal = vi.fn();
    const queue = createWriteQueue({ db, retries: 3, onFatal });
    const ids = await queue.enqueue([{ characterId: 1, ops: [
      { kind: 'insert', entry: entry() }, { kind: 'update', id: -1, quantity: 6 },
    ] }]);
    expect(ids.get(-1)).toBe(101);
    expect(calls[3].params).toEqual([6, 101, 1]);
    expect(onFatal).not.toHaveBeenCalled();
  });
});

it('rejects ambiguous temporary ids before starting a batch', async () => {
  const { db, state } = fakeDb();
  const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
  await expect(queue.enqueue([
    { characterId: 1, ops: [{ kind: 'insert', entry: entry() }] },
    { characterId: 2, ops: [{ kind: 'insert', entry: entry() }] },
  ])).rejects.toThrow(/distinct/);
  expect(state.transactions).toBe(0);
  await queue.drain(1);
  await queue.drain(2);
});

it('snapshots enqueued writes before the caller can mutate them', async () => {
  const { db, calls } = fakeDb();
  const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
  const item = entry();
  const pending = queue.enqueue([{ characterId: 1, ops: [{ kind: 'insert', entry: item }] }]);
  item.quantity = 99;
  await pending;
  expect(calls[0].params[2]).toBe(5);
});

it('reports a fatal batch failure for both characters', async () => {
  const { db, state } = fakeDb();
  state.beforeExecute = async () => { throw new Error('offline'); };
  const onFatal = vi.fn();
  const queue = createWriteQueue({ db, retries: 1, onFatal });
  await expect(queue.enqueue([
    { characterId: 1, ops: [{ kind: 'delete', id: 10 }] },
    { characterId: 2, ops: [{ kind: 'delete', id: 20 }] },
  ])).rejects.toThrow('offline');
  expect(onFatal.mock.calls.map(call => call[0])).toEqual([1, 2]);
});


it('a failed write backs off between retries', async () => {
  vi.useFakeTimers();
  try {
    const { db, state } = fakeDb();
    const retries = makeConfig().inventory.writeRetries;
    expect(retries).toBe(3); // Includes the initial attempt: two retry delays.
    const attempts: number[] = [];
    state.beforeExecute = async () => {
      attempts.push(Date.now());
      if (attempts.length < retries) throw new Error('temporarily offline');
    };
    const onFatal = vi.fn();
    const queue = createWriteQueue({ db, retries, onFatal });
    const start = Date.now();
    const pending = queue.enqueue([{ characterId: 1, ops: [{ kind: 'delete', id: 10 }] }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(attempts).toEqual([start]);
    await vi.advanceTimersByTimeAsync(99);
    expect(attempts).toEqual([start]);
    await vi.advanceTimersByTimeAsync(1);
    expect(attempts).toEqual([start, start + 100]);
    await vi.advanceTimersByTimeAsync(499);
    expect(attempts).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await pending;
    expect(attempts).toEqual([start, start + 100, start + 600]);
    expect(onFatal).not.toHaveBeenCalled();
    await queue.drain(1);
  } finally { vi.clearAllTimers(); vi.useRealTimers(); }
});

it('orders ground insert update and delete across characters and ground-only removal', async () => {
  const { db, calls, state } = fakeDb();
  const gate = deferred();
  const started = deferred();
  state.beforeExecute = async () => { started.resolve(); await gate.promise; };
  const queue = createWriteQueue({ db, retries: 1, onFatal: vi.fn() });
  const items = [{ item: 'cash', quantity: 2, quality: null, parts: [], metadata: null }];
  const insert = queue.enqueue([{ characterId: 1, ops: [], ground: { insert: {
    id: 7, x: 0, y: 0, z: 0, dimension: 5, items, expiresAt: new Date(60_000),
  } } }]);
  await started.promise;
  const remaining = [{ ...items[0]!, quantity: 1 }];
  const update = queue.enqueue([{ characterId: 2, ops: [], ground: { update: { id: 7, items: remaining } } }]);
  const remove = queue.enqueue([{ ops: [], ground: { delete: 7 } }]);
  await Promise.resolve();
  expect(state.transactions).toBe(1);
  gate.resolve();
  await Promise.all([insert, update, remove]);
  expect(calls.map(c => c.sql.split(' ')[0])).toEqual(['INSERT', 'UPDATE', 'DELETE']);
  expect(calls[0]!.params).toEqual([7, 0, 0, 0, 5, JSON.stringify(items), new Date(60_000)]);
  expect(calls[1]!.params).toEqual([JSON.stringify(remaining), 7]);
  expect(state.ground).toEqual([]);
});

it('runs extra statements in the same transaction, after the ops', async () => {
  const { db, calls } = fakeDb();
  const queue = createWriteQueue({ db, retries: 3, onFatal: vi.fn() });
  await queue.enqueue([{ characterId: 1, ops: [{ kind: 'delete', id: 10 }],
    extra: [{ sql: 'UPDATE bank_accounts SET balance = balance + ? WHERE id = ?', params: [-5, 3] }] }]);
  expect(calls.map(c => c.sql.split(' ')[0])).toEqual(['DELETE', 'UPDATE']);
  expect(calls[1]).toEqual({ sql: 'UPDATE bank_accounts SET balance = balance + ? WHERE id = ?', params: [-5, 3], transaction: 1 });
  expect(calls[0]!.transaction).toBe(1);
});
