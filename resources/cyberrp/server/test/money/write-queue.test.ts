import { describe, expect, it, vi } from 'vitest';
import { createMoneyWriteQueue, isPermanentDbError } from '../../src/money/write-queue';
import { deferred, fakeDb } from '../inventory/fake-db';

const stmt = (n: number) => ({ sql: 'UPDATE bank_accounts SET balance = balance + ? WHERE id = ?', params: [n, 1] });

describe('money write queue', () => {
  it('runs batches one after another, each in one transaction', async () => {
    const { db, calls, state } = fakeDb();
    const gate = deferred();
    const started = deferred();
    state.beforeExecute = async () => { started.resolve(); await gate.promise; };
    const queue = createMoneyWriteQueue({ db, onFailure: vi.fn(), onAbandon: vi.fn(), onDrop: vi.fn() });
    queue.enqueue([stmt(1), stmt(2)]);
    await started.promise;
    queue.enqueue([stmt(3)]);
    expect(state.transactions).toBe(1);
    gate.resolve();
    await queue.drain();
    expect(calls.map(c => [c.params[0], c.transaction])).toEqual([[1, 1], [2, 1], [3, 2]]);
  });

  it('a failing batch is retried until it succeeds, later batches wait behind it', async () => {
    const { db, calls, state } = fakeDb();
    const error = new Error('offline');
    let failures = 5;
    state.beforeExecute = async () => { if (failures-- > 0) throw error; };
    const onFailure = vi.fn();
    const waits: number[] = [];
    const queue = createMoneyWriteQueue({ db, onFailure, onAbandon: vi.fn(), onDrop: vi.fn(), wait: async ms => { waits.push(ms); } });
    queue.enqueue([stmt(1)]);
    queue.enqueue([stmt(2)]);
    await queue.drain();
    expect(waits).toEqual([100, 500, 2000, 30_000, 30_000]);
    expect(onFailure).toHaveBeenCalledTimes(5);
    expect(onFailure).toHaveBeenLastCalledWith([stmt(1)], error, 5);
    expect(state.transactions).toBe(7);
    expect(calls.slice(-2).map(c => [c.params[0], c.transaction])).toEqual([[1, 6], [2, 7]]);
  });

  it('a batch failing with a permanent error is dropped, reported and undone, later batches go on', async () => {
    const { db, calls, state } = fakeDb();
    const fk = Object.assign(new Error('Cannot add or update a child row: a foreign key constraint fails'),
      { sqlState: '23000', errno: 1452, code: 'ER_NO_REFERENCED_ROW_2', fatal: false });
    let failures = 1;
    state.beforeExecute = async () => { if (failures-- > 0) throw fk; };
    const onFailure = vi.fn();
    const onDrop = vi.fn();
    const undo = vi.fn();
    const waits: number[] = [];
    const queue = createMoneyWriteQueue({ db, onFailure, onAbandon: vi.fn(), onDrop, wait: async ms => { waits.push(ms); } });
    queue.enqueue([stmt(1)], undo);
    queue.enqueue([stmt(2)]);
    await queue.drain();
    expect(onDrop).toHaveBeenCalledExactlyOnceWith([stmt(1)], fk);
    expect(undo).toHaveBeenCalledOnce();
    expect(onFailure).not.toHaveBeenCalled();
    expect(waits).toEqual([]);
    expect(calls.at(-1)).toMatchObject({ params: [2, 1], transaction: 2 });
  });

  it('data errors are permanent too, connection errors are not', () => {
    expect(isPermanentDbError({ sqlState: '22001', errno: 1406, fatal: false })).toBe(true);
    expect(isPermanentDbError({ sqlState: '23000', errno: 1452, fatal: false })).toBe(true);
    expect(isPermanentDbError({ sqlState: '23000', fatal: true })).toBe(false);
    expect(isPermanentDbError({ sqlState: '08S01', errno: 2013, fatal: true })).toBe(false);
    expect(isPermanentDbError({ code: 'ECONNREFUSED' })).toBe(false);
    expect(isPermanentDbError(new Error('offline'))).toBe(false);
    expect(isPermanentDbError(undefined)).toBe(false);
  });

  it('a connection error keeps the endless retry and never undoes the batch', async () => {
    const { db, state } = fakeDb();
    const lost = Object.assign(new Error('socket closed'), { sqlState: '08S01', errno: 2013, fatal: true });
    let failures = 4;
    state.beforeExecute = async () => { if (failures-- > 0) throw lost; };
    const onFailure = vi.fn();
    const onDrop = vi.fn();
    const undo = vi.fn();
    const queue = createMoneyWriteQueue({ db, onFailure, onAbandon: vi.fn(), onDrop, wait: async () => {} });
    queue.enqueue([stmt(1)], undo);
    await queue.drain();
    expect(onFailure).toHaveBeenCalledTimes(4);
    expect(onDrop).not.toHaveBeenCalled();
    expect(undo).not.toHaveBeenCalled();
    expect(state.transactions).toBe(5);
  });

  it('once stopping, a failing batch is given up instead of retried forever', async () => {
    const { db, state } = fakeDb();
    state.beforeExecute = async () => { throw new Error('pool closed'); };
    const onFailure = vi.fn();
    const onAbandon = vi.fn();
    let release!: () => void;
    const queue = createMoneyWriteQueue({ db, onFailure, onAbandon, onDrop: vi.fn(),
      wait: () => new Promise<void>(resolve => { release = resolve; }) });
    queue.enqueue([stmt(1)]);
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
    await queue.stop(1000);
    expect(onAbandon).toHaveBeenCalledExactlyOnceWith([stmt(1)], expect.any(Error));
    expect(release).toBeTypeOf('function');
  });

  it('stop waits at most the given time', async () => {
    const { db, state } = fakeDb();
    const gate = deferred();
    state.beforeExecute = () => gate.promise;
    const queue = createMoneyWriteQueue({ db, onFailure: vi.fn(), onAbandon: vi.fn(), onDrop: vi.fn() });
    queue.enqueue([stmt(1)]);
    const started = Date.now();
    await queue.stop(50);
    expect(Date.now() - started).toBeLessThan(1000);
    gate.resolve();
  });
});
