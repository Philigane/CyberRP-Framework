import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_MAJOR } from '@cyberrp/sdk/server';
import type { CyberRPCoreHandle } from '@cyberrp/sdk/types';
import { startCore, type BootDeps } from '../src/bootstrap';
import { Emitter } from '../src/core/emitter';
import { PlayerRegistry } from '../src/core/player-registry';
import { parseConfig } from '../src/config/config';
import { IdentityRegistry } from '../src/identity/identity-registry';
import { SessionManager } from '../src/session/session-manager';
import type { MoneyService } from '../src/money/service';
import type { JobsService } from '../src/jobs/service';
import type { createPayroll } from '../src/jobs/payroll';

const vehicleServices: import('../src/vehicles/service').VehicleService[] = [];
vi.mock('../src/vehicles/service', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/vehicles/service')>();
  return { ...original, createVehicleService: (...args: Parameters<typeof original.createVehicleService>) => {
    const service = original.createVehicleService(...args); vehicleServices.push(service); return service;
  } };
});
const vehicleWorlds: import('../src/vehicles/world').VehicleWorld[] = [];
vi.mock('../src/vehicles/world', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/vehicles/world')>();
  return { ...original, createVehicleWorld: (...args: Parameters<typeof original.createVehicleWorld>) => {
    const world = original.createVehicleWorld(...args); vehicleWorlds.push(world); return world;
  } };
});

const payrolls: ReturnType<typeof createPayroll>[] = [];
vi.mock('../src/jobs/payroll', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/jobs/payroll')>();
  return { ...original, createPayroll: (...args: Parameters<typeof original.createPayroll>) => {
    const payroll = original.createPayroll(...args);
    payrolls.push(payroll);
    return payroll;
  } };
});

const jobsServices: JobsService[] = [];
vi.mock('../src/jobs/service', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/jobs/service')>();
  return { ...original, createJobsService: (...args: Parameters<typeof original.createJobsService>) => {
    const service = original.createJobsService(...args);
    jobsServices.push(service);
    return service;
  } };
});

// Records the bank service each startup creates, to watch its stop.
const moneyServices: MoneyService[] = [];
vi.mock('../src/money/service', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/money/service')>();
  return {
    ...original,
    createMoneyService: (...args: Parameters<typeof original.createMoneyService>) => {
      const service = original.createMoneyService(...args);
      moneyServices.push(service);
      return service;
    },
  };
});

const dbEnv = {
  CYBERRP_DB_HOST: 'h',
  CYBERRP_DB_PORT: '3306',
  CYBERRP_DB_NAME: 'n',
  CYBERRP_DB_USER: 'u',
  CYBERRP_DB_PASSWORD: 'p',
};

function fakeDeps(over: Partial<BootDeps> = {}) {
  const handlers = new Map<string, unknown[]>();
  const emitted: string[] = [];
  const mp = {
    events: {
      on: vi.fn((event: string, fn: unknown) => {
        handlers.set(event, [...(handlers.get(event) ?? []), fn]);
      }),
      off: vi.fn((event: string, fn: unknown) => {
        handlers.set(event, (handlers.get(event) ?? []).filter((h) => h !== fn));
      }),
      emit: vi.fn((event: string) => void emitted.push(event)),
    },
    players: { at: vi.fn(() => undefined) },
  };
  const transport = { apply: vi.fn() };
  const log = vi.fn();
  const deps: BootDeps = {
    mp: mp as never,
    loadConfig: () => parseConfig({}, dbEnv),
    createDb: vi.fn(async () => {
      throw new Error('connection refused');
    }),
    createTransport: () => transport as never,
    log,
    ...over,
  };
  return { deps, handlers, emitted, transport, log };
}

describe('startCore', () => {
  it('a config error aborts the startup: no handshake, no rpc, no db', async () => {
    const createDb = vi.fn();
    const t = fakeDeps({
      loadConfig: () => parseConfig({ identityProvider: 'dev' }, { ...dbEnv, NODE_ENV: 'production' }),
      createDb: createDb as never,
    });
    expect(await startCore(t.deps)).toBeUndefined();
    expect(createDb).not.toHaveBeenCalled();
    expect(t.handlers.has('cyberrp:handshake')).toBe(false);
    expect(t.emitted).not.toContain('cyberrp:started');
    expect(t.transport.apply).not.toHaveBeenCalled();
    expect(String(t.log.mock.calls[0]?.[0])).toMatch(/startup aborted/);
  });

  it('a database error aborts the startup', async () => {
    const t = fakeDeps();
    expect(await startCore(t.deps)).toBeUndefined();
    expect(t.handlers.has('cyberrp:handshake')).toBe(false);
    expect(t.transport.apply).not.toHaveBeenCalled();
    expect(t.log).toHaveBeenCalledWith(
      expect.stringMatching(/startup aborted/),
      expect.any(Error),
    );
  });
});

/** An empty database that records the order of what happens. */
function fakeDb(order: string[]) {
  const db = {
    query: vi.fn(async (_sql: string, _params?: unknown[]): Promise<unknown[]> => []),
    execute: vi.fn(async (sql: string, _params?: unknown[]) => {
      if (/INSERT INTO restart_sessions/.test(sql)) order.push('restart rows');
      return { affectedRows: 0, insertId: 0 };
    }),
    transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db)),
    close: vi.fn(async () => void order.push('close')),
  };
  return db;
}

describe('startCore stop sequence', () => {
  afterEach(() => vi.restoreAllMocks());

  async function started(rows?: (sql: string) => unknown[]) {
    const order: string[] = [];
    const db = fakeDb(order);
    if (rows) db.query.mockImplementation(async (sql) => rows(sql));
    let timers = 0;
    const t = fakeDeps({
      createDb: vi.fn(async () => db) as never,
      setIntervalFn: vi.fn(() => ++timers),
      clearIntervalFn: vi.fn(),
    });
    vi.spyOn(SessionManager.prototype, 'snapshot').mockImplementation(() => {
      order.push('snapshot');
      return [{ mpPlayerId: 1, state: { kind: 'playing', accountId: 2, characterId: 3 } }];
    });
    vi.spyOn(SessionManager.prototype, 'shutdown').mockImplementation(async () => {
      order.push('save sessions');
    });
    const core = await startCore(t.deps);
    expect(core).toBeDefined();
    return { ...t, core: core!, order, db };
  }

  it('takes the snapshot before any await and writes the restart rows before saving sessions', async () => {
    const t = await started();
    const done = t.core.stop();
    // synchronous part: the snapshot is already taken
    expect(t.order).toEqual(['snapshot']);
    expect(t.emitted).toContain('cyberrp:stopping');
    await done;
    expect(t.order).toEqual(['snapshot', 'restart rows', 'save sessions', 'close']);
  });

  it('wires jobs lifecycle by character id and exposes loaded memberships in player.ext.jobs', async () => {
    const on = vi.spyOn(Emitter.prototype, 'on');
    const t = await started();
    const jobs = jobsServices.at(-1)!;
    const loaded = vi.spyOn(jobs, 'playerLoaded');
    const dropped = vi.spyOn(jobs, 'playerDropped');
    const deleted = vi.spyOn(jobs, 'characterDeleted');
    const reset = vi.spyOn(payrolls.at(-1)!, 'reset');
    const player = { id: 8, character: { id: 3 }, ext: {} as Record<string, unknown> };
    vi.spyOn(PlayerRegistry.prototype, 'state').mockReturnValue(player as never);
    const listeners = (name: string) => on.mock.calls.filter(([event]) => event === name).map(([, handler]) => handler);
    // Only the jobs lifecycle listener; other listeners need a complete runtime player.
    listeners('playerLoaded')[0]!(player);
    expect(loaded).toHaveBeenCalledWith(3);
    expect(player.ext.jobs).toEqual({ ok: true, data: { memberships: [], onDuty: [] } });
    for (const listener of listeners('playerDropped')) listener({ playerId: 8, characterId: 3, accountId: 2 });
    expect(dropped).toHaveBeenCalledWith(3);
    expect(reset.mock.calls).toEqual([[3], [3]]);
    for (const listener of listeners('characterDeleted')) listener({ characterId: 3, accountId: 2 });
    expect(deleted).toHaveBeenCalledWith(3);
    await jobs.drain();
    await t.core.stop();
  });

  it('loads vehicles and wires deletion, organization closure, access and native vehicle events', async () => {
    const on = vi.spyOn(Emitter.prototype, 'on');
    const t = await started(); const vehicles = vehicleServices.at(-1)!; const world = vehicleWorlds.at(-1)!;
    expect(vehicles).toBeDefined(); expect(world).toBeDefined();
    expect(t.db.query).toHaveBeenCalledWith('SELECT * FROM vehicles ORDER BY id');
    const deleted = vi.spyOn(vehicles, 'characterDeleted'); const closed = vi.spyOn(vehicles, 'organizationClosed');
    const member = vi.spyOn(vehicles, 'memberChanged'); const enter = vi.spyOn(world, 'enter');
    const exit = vi.spyOn(world, 'exit'); const despawn = vi.spyOn(world, 'vehicleDespawn');
    for (const [, fn] of on.mock.calls.filter(([event]) => event === 'characterDeleted')) fn({ characterId: 123 });
    expect(deleted).toHaveBeenCalledWith(123);
    const jobs = jobsServices.at(-1)!;
    jobs.events.emit('memberChanged', { orgId: 4, characterId: 123 }); expect(member).toHaveBeenCalledWith(4);
    jobs.events.emit('closed', { orgId: 4 }); expect(closed).toHaveBeenCalledWith(4);
    for (const fn of t.handlers.get('playerEnterVehicle') ?? []) (fn as Function)(7, 9, 0);
    for (const fn of t.handlers.get('playerExitVehicle') ?? []) (fn as Function)(7, 9);
    for (const fn of t.handlers.get('vehicleDespawn') ?? []) (fn as Function)(9);
    expect(enter).toHaveBeenCalledWith(7, 9, 0); expect(exit).toHaveBeenCalledWith(7, 9); expect(despawn).toHaveBeenCalledWith(9);
    await vehicles.drain(); await t.core.stop();
  });

  it('settles the due bills of a closed organisation and tells the SDK listeners', async () => {
    const t = await started((sql) => sql.includes('FROM bills') ? [{ id: 7, organization_id: 4, issuer_character_id: null, debtor_character_id: 3,
      debtor_org_id: null, plate: null, chip_serial: null, kind: 'invoice', amount: 10, reason: 'x', state: 'due', created_at: new Date(0),
      settled_at: null, paid_from_number: null }] : []);
    const emit = vi.spyOn(Emitter.prototype, 'emit');
    jobsServices.at(-1)!.events.emit('closed', { orgId: 4 });
    expect(emit.mock.calls.filter(([event]) => String(event) === 'billSettled')).toEqual([
      ['billSettled', { bill: expect.objectContaining({ id: 7, state: 'cancelled' }) }]]);
    await t.core.stop();
  });

  it('ticks payroll every 10 seconds and clears its timer at stop', async () => {
    const t = await started();
    expect(payrolls.at(-1)).toBeDefined();
    const tick = vi.spyOn(payrolls.at(-1)!, 'tick');
    const timers = t.deps.setIntervalFn as ReturnType<typeof vi.fn>;
    let payrollHandle: unknown;
    for (const [index, [fn, ms]] of timers.mock.calls.entries()) {
      if (ms !== 10_000) continue;
      const before = tick.mock.calls.length;
      fn();
      if (tick.mock.calls.length > before) payrollHandle = timers.mock.results[index]!.value;
    }
    expect(tick).toHaveBeenCalledTimes(1);
    await t.core.stop();
    expect(t.deps.clearIntervalFn).toHaveBeenCalledWith(payrollHandle);
  });

  it('drains the bank writes after the sessions are saved and before the database closes', async () => {
    const t = await started();
    const money = moneyServices.at(-1)!;
    const stop = money.stop;
    vi.spyOn(money, 'stop').mockImplementation(async (ms) => {
      t.order.push('drain money');
      expect(ms).toBeGreaterThan(0);
      await stop(ms);
    });
    await t.core.stop();
    expect(t.order).toEqual(['snapshot', 'restart rows', 'save sessions', 'drain money', 'close']);
  });

  it('refreshes the restart rows every 10 s, because the runtime does not wait for the stop', async () => {
    const t = await started();
    const calls = (t.deps.setIntervalFn as ReturnType<typeof vi.fn>).mock.calls as [
      () => void,
      number,
    ][];
    const index = calls.findIndex(([, ms]) => ms === 10_000);
    expect(index).toBeGreaterThanOrEqual(0);
    const refresh = calls[index]!;
    const handle = (t.deps.setIntervalFn as ReturnType<typeof vi.fn>).mock.results[index]!.value;
    t.order.length = 0;
    refresh[0]();
    await vi.waitFor(() => expect(t.order).toEqual(['snapshot', 'restart rows']));
    // the refresh stops with the core, in the synchronous part
    void t.core.stop();
    expect(t.deps.clearIntervalFn).toHaveBeenCalledWith(handle);
  });

  it('the resourceStop handler returns the stop promise', async () => {
    const t = await started();
    const [handler] = t.handlers.get('resourceStop') as (() => unknown)[];
    const r = handler!();
    expect(r).toBeInstanceOf(Promise);
    await r;
    expect(t.order).toContain('close');
  });

  it('registers the dev provider only when the config selects it', async () => {
    const register = vi.spyOn(IdentityRegistry.prototype, 'register');
    const names = () => register.mock.calls.map(([p]) => p.name);
    await startCore(fakeDeps({ createDb: vi.fn(async () => fakeDb([])) as never }).deps);
    expect(names()).toEqual(['local']);
    register.mockClear();
    await startCore(
      fakeDeps({
        createDb: vi.fn(async () => fakeDb([])) as never,
        loadConfig: () => parseConfig({ identityProvider: 'dev' }, dbEnv),
      }).deps,
    );
    expect(names()).toEqual(['dev', 'local']);
  });

  it('a failing restart recovery degrades to no resume instead of aborting the startup', async () => {
    const db = fakeDb([]);
    db.query.mockImplementation(async (sql: string) => {
      if (/FROM restart_sessions/.test(sql)) throw new Error('lock wait timeout');
      return [];
    });
    const t = fakeDeps({ createDb: vi.fn(async () => db) as never });
    const core = await startCore(t.deps);
    expect(core).toBeDefined();
    expect(t.transport.apply).toHaveBeenCalled();
    expect(t.emitted).toContain('cyberrp:started');
    expect(t.log).toHaveBeenCalledWith(
      expect.stringMatching(/restart recovery failed/),
      expect.any(Error),
    );
    expect(t.log).not.toHaveBeenCalledWith(expect.stringMatching(/startup aborted/), expect.anything());
  });

  it('opens the missing personal bank accounts at startup', async () => {
    const db = fakeDb([]);
    db.query.mockImplementation(async (sql: string) => (/FROM characters WHERE deleted_at IS NULL/.test(sql) ? [{ id: 4 }] : []));
    const t = fakeDeps({ createDb: vi.fn(async () => db) as never });
    expect(await startCore(t.deps)).toBeDefined();
    expect(db.execute).toHaveBeenCalledWith(expect.stringMatching(/^INSERT INTO bank_accounts/), expect.any(Array));
    expect(db.execute).toHaveBeenCalledWith(expect.stringMatching(/^INSERT INTO bank_account_holders/), [1, 4]);
    expect(t.log).toHaveBeenCalledWith('CyberRP: [money] opened 1 missing personal account(s)');
  });

  it('a failing bank load aborts the startup', async () => {
    const db = fakeDb([]);
    db.query.mockImplementation(async (sql: string) => {
      if (/FROM bank_accounts/.test(sql)) throw new Error('db gone');
      return [];
    });
    const t = fakeDeps({ createDb: vi.fn(async () => db) as never });
    expect(await startCore(t.deps)).toBeUndefined();
    expect(t.log).toHaveBeenCalledWith(expect.stringMatching(/startup aborted/), expect.any(Error));
  });

  it('a failing startup draft purge degrades to no purge instead of aborting the startup', async () => {
    const db = fakeDb([]);
    db.execute.mockImplementation(async (sql: string) => {
      if (/DELETE FROM character_drafts/.test(sql)) throw new Error('db gone');
      return { affectedRows: 0, insertId: 0 };
    });
    const t = fakeDeps({ createDb: vi.fn(async () => db) as never });
    const core = await startCore(t.deps);
    expect(core).toBeDefined();
    expect(t.transport.apply).toHaveBeenCalled();
    expect(t.log).toHaveBeenCalledWith(
      expect.stringMatching(/draft purge failed/),
      expect.any(Error),
    );
    expect(t.log).not.toHaveBeenCalledWith(expect.stringMatching(/startup aborted/), expect.anything());
  });

  it('a failure after the handshake announces the stop and removes the handshake', async () => {
    const order: string[] = [];
    const db = fakeDb(order);
    const t = fakeDeps({ createDb: vi.fn(async () => db) as never });
    t.transport.apply.mockImplementation(() => {
      throw new Error('rpc broken');
    });
    expect(await startCore(t.deps)).toBeUndefined();
    expect(t.emitted).toEqual(['cyberrp:started', 'cyberrp:stopping']);
    expect(t.handlers.get('cyberrp:handshake')).toEqual([]);
    expect(db.close).toHaveBeenCalled();
    expect(t.log).toHaveBeenCalledWith(expect.stringMatching(/startup aborted/), expect.any(Error));
  });
});

describe('startCore resource map points', () => {
  afterEach(() => vi.restoreAllMocks());

  const def = { position: { x: 1, y: 2, z: 3 }, icon: 'atm' as const, label: { fr: 'Distributeur', en: 'ATM' } };

  async function started(json: unknown = {}) {
    // the core's emitter is internal: catch it on its first subscription
    type Loaded = Emitter<{ playerLoaded(p: unknown): void }>;
    const emitters: Loaded[] = [];
    const on = Emitter.prototype.on;
    vi.spyOn(Emitter.prototype, 'on').mockImplementation(function (this: Loaded, event, handler, owner) {
      if (!emitters.includes(this)) emitters.push(this);
      return on.call(this, event, handler, owner);
    });
    const player = { id: 7, name: 'V', locale: 'fr', character: { id: 3 }, isValid: () => true };
    vi.spyOn(PlayerRegistry.prototype, 'all').mockReturnValue([player as never]);
    const t = fakeDeps({ createDb: vi.fn(async () => fakeDb([])) as never, loadConfig: () => parseConfig(json, dbEnv) });
    const mapPoints = vi.fn();
    const uiConfig = vi.fn();
    Object.assign(t.transport, { playerLoaded: vi.fn(), mapPoints, uiConfig });
    expect(await startCore(t.deps)).toBeDefined();
    const [handshake] = t.handlers.get('cyberrp:handshake') as ((major: number, owner: string, reply: (r: { handle: CyberRPCoreHandle }) => void) => void)[];
    let handle!: CyberRPCoreHandle;
    handshake!(API_MAJOR, 'bank', (r) => { handle = r.handle; });
    const loaded = () => {
      for (const emitter of emitters) emitter.emit('playerLoaded', player);
    };
    return { handle, mapPoints, uiConfig, loaded };
  }

  it('sends the list on playerLoaded, coalesces the changes of one tick, removes the points of a released owner', async () => {
    const t = await started();
    t.loaded();
    expect(t.mapPoints).toHaveBeenCalledExactlyOnceWith(7, []);
    t.mapPoints.mockClear();
    const bank = t.handle.forOwner('bank').map;
    bank.setPoint('a', def);
    bank.setPoint('b', def);
    bank.setPoint('c', def);
    expect(t.mapPoints).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(t.mapPoints).toHaveBeenCalledOnce();
    expect(t.mapPoints.mock.calls[0]![0]).toBe(7);
    expect((t.mapPoints.mock.calls[0]![1] as { key: string }[]).map(p => p.key)).toEqual(['bank/a', 'bank/b', 'bank/c']);
    t.mapPoints.mockClear();
    void t.handle.releaseOwner('bank');
    await Promise.resolve();
    expect(t.mapPoints).toHaveBeenCalledExactlyOnceWith(7, []);
  });

  it('sends the notifications config (notifications.max, defaultSeconds) on playerLoaded', async () => {
    const t = await started({ notifications: { max: 3, defaultSeconds: 8 } });
    t.loaded();
    expect(t.uiConfig).toHaveBeenCalledExactlyOnceWith(7, { maxNotifications: 3, defaultSeconds: 8 });
  });
});
