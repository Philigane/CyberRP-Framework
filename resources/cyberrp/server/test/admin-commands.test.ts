import { expect, it, vi } from 'vitest';
import { installAdminCommands, type AdminCommandsPort } from '../src/admin/commands';
import type { AdminGroup } from '../src/admin/groups';

it('takes admin authority only from the terminal and binds it to the account', async () => {
  const handlers = new Map<string, Parameters<AdminCommandsPort['add']>[1]>();
  const commands = { add: handlers.set.bind(handlers) };
  const setPosition = vi.fn();
  const kick = vi.fn();
  const players = new Map([[2, { id: 2, accountId: 7, ext: { origin: 'nomad' }, setPosition, kick }]]);
  const noclip = vi.fn();
  const stealth = vi.fn(() => true);
  const publishStealth = vi.fn();
  const flightState = vi.fn();
  const notice = vi.fn();
  const reportPosition = vi.fn();
  const unstuckSpawn = vi.fn(() => ({ x: 10, y: 20, z: 30, yaw: 90 }));
  const requestUnstuck = vi.fn();
  const setBan = vi.fn(async () => true);
  const kickAccount = vi.fn();
  const saveUnstuck = vi.fn();
  const groups = new Map<number, AdminGroup>();
  const admin = installAdminCommands(commands, {
    player: (id) => players.get(id) as never,
    getGroup: (id) => groups.get(id) ?? 'user',
    setGroup: async (id, group) => {
      if (![7, 8, 22].includes(id)) return false;
      groups.set(id, group);
      return true;
    },
    setBan,
    kickAccount,
    position: () => undefined,
    reportPosition,
    unstuckSpawn,
    requestUnstuck,
    saveUnstuck,
    noclip,
    stealth,
    publishStealth,
    flightState,
    notice,
    log: vi.fn(),
  });
  const run = (name: string, id: number | null, ...args: string[]) =>
    handlers.get(name)!(id === null ? null : { id }, args);

  await run('rpgroup', 2, '2', 'admin');
  expect(admin.menuState(2)).toBeNull();
  expect(admin.executeMenuAction(2, { action: 'position' })).toEqual({ ok: false, reason: 'forbidden' });
  expect(admin.executeMenuAction(2, { action: 'stealth' })).toEqual({ ok: false, reason: 'forbidden' });
  run('rppos', 2);
  expect(reportPosition).not.toHaveBeenCalled();
  run('rpnoclip', 2);
  expect(noclip).not.toHaveBeenCalled();
  await run('rpgroup', 0, '2', 'admin');
  expect(groups.has(2)).toBe(false);
  await run('rpgroup', 0, '22', 'admin');
  expect(groups.get(22)).toBe('admin');
  await run('rpgroup', 0, '7', 'admin');
  expect(admin.menuState(2)).toEqual({ noclip: false, invisible: false });
  expect(admin.executeMenuAction(2, { action: 'stealth' })).toEqual({ ok: true });
  expect(noclip).not.toHaveBeenCalled();
  expect(flightState).toHaveBeenLastCalledWith(2, { noclip: false, invisible: true });
  run('rpnoclip', 2);
  expect(admin.menuState(2)).toEqual({ noclip: true, invisible: true });
  run('rpnoclip', 2);
  expect(flightState).toHaveBeenLastCalledWith(2, { noclip: false, invisible: true });
  expect(admin.isProtected(2)).toBe(true);
  run('rpinvisible', 2);
  expect(flightState).toHaveBeenLastCalledWith(2, { noclip: false, invisible: false });
  expect(admin.executeMenuAction(2, { action: 'teleport', position: { x: 0, y: 0, z: 0 } })).toEqual({ ok: false, reason: 'invalid' });
  run('rppos', 2);
  expect(reportPosition).toHaveBeenCalledWith(2, undefined);
  run('rpnoclip', 2);
  expect(noclip).toHaveBeenLastCalledWith(2, true);
  expect(admin.executeMenuAction(2, { action: 'stealth' })).toEqual({ ok: true });
  expect(stealth).toHaveBeenLastCalledWith(2, true);
  expect(admin.isProtected(2)).toBe(true);
  expect(admin.isProtected(42)).toBe(false);
  expect(admin.hiddenPlayersFor(42)).toEqual([2]);
  expect(admin.hiddenPlayersFor(2)).toEqual([]);
  players.set(42, { id: 42, accountId: 22, ext: { origin: 'nomad' }, setPosition, kick });
  expect(admin.hiddenPlayersFor(42)).toEqual([]);
  players.delete(42);
  expect(publishStealth).toHaveBeenCalled();
  run('rptp', 2, '0', '0', '0');
  expect(setPosition).not.toHaveBeenCalled();
  run('rptp', 2, '1', '2', '3');
  expect(stealth).toHaveBeenLastCalledWith(2, false);
  expect(admin.hiddenPlayersFor(42)).toEqual([]);
  expect(admin.isProtected(2)).toBe(false);
  expect(flightState).toHaveBeenLastCalledWith(2, { noclip: false, invisible: false });
  expect(noclip).toHaveBeenLastCalledWith(2, false);
  expect(setPosition).toHaveBeenCalledWith({ x: 1, y: 2, z: 3 }, undefined);

  admin.forgetPlayer(2);
  players.set(2, { id: 2, accountId: 8, ext: { origin: 'nomad' }, setPosition, kick });
  run('rpnoclip', 2);
  expect(notice).toHaveBeenLastCalledWith(2, expect.stringContaining('permission refusée'));
  players.set(3, { id: 3, accountId: 7, ext: { origin: 'nomad' }, setPosition, kick });
  run('rpnoclip', 3);
  expect(noclip).toHaveBeenLastCalledWith(3, true);
  await run('rpgroup', null, '7', 'user');
  expect(noclip).toHaveBeenLastCalledWith(3, false);

  run('unstuck', 2);
  run('unstuck', null, '2', '10');
  run('unstuck', null, '99');
  expect(requestUnstuck).not.toHaveBeenCalled();
  run('unstuck', 0, '2');
  const position = { x: 10, y: 20, z: 30 };
  expect(unstuckSpawn).toHaveBeenCalledWith('nomad');
  expect(requestUnstuck).toHaveBeenCalledExactlyOnceWith(2, { requestId: 1, position, yaw: 90 });
  await admin.confirmUnstuck(3, 1, position);
  await admin.confirmUnstuck(2, 1, { x: 999, y: 20, z: 30 });
  expect(saveUnstuck).not.toHaveBeenCalled();
  await admin.confirmUnstuck(2, 1, { x: 11, y: 20, z: 30 });
  await admin.confirmUnstuck(2, 1, position);
  expect(saveUnstuck).toHaveBeenCalledExactlyOnceWith(2, { ...position, yaw: 90 });

  await run('rpgroup', null, '7', 'admin');
  run('rpnoclip', 3);
  run('unstuck', 3, '2');
  expect(requestUnstuck).toHaveBeenLastCalledWith(2, { requestId: 2, position, yaw: 90 });
  run('unstuck', 3);
  expect(noclip).toHaveBeenLastCalledWith(3, false);
  expect(requestUnstuck).toHaveBeenLastCalledWith(3, { requestId: 3, position, yaw: 90 });
  expect(admin.executeMenuAction(3, { action: 'unstuck', playerId: 99 })).toEqual({ ok: false, reason: 'notFound' });
  expect(admin.executeMenuAction(3, { action: 'unstuck', playerId: 2 })).toEqual({ ok: true });
  expect(requestUnstuck).toHaveBeenLastCalledWith(2, { requestId: 4, position, yaw: 90 });
  expect(admin.executeMenuAction(2, { action: 'kick', playerId: 3, reason: 'Test' })).toEqual({ ok: false, reason: 'forbidden' });
  expect(admin.executeMenuAction(3, { action: 'kick', playerId: 3, reason: 'Test' })).toEqual({ ok: false, reason: 'self' });
  expect(admin.executeMenuAction(3, { action: 'kick', playerId: 2, reason: ' ' })).toEqual({ ok: false, reason: 'invalid' });
  expect(admin.executeMenuAction(3, { action: 'kick', playerId: 2, reason: 'Test' })).toEqual({ ok: true });
  expect(kick).toHaveBeenCalledExactlyOnceWith('Test');
  expect(await admin.executeMenuAction(2, { action: 'ban', accountId: 7, reason: 'Test' })).toEqual({ ok: false, reason: 'forbidden' });
  expect(await admin.executeMenuAction(3, { action: 'ban', accountId: 7, reason: 'Test' })).toEqual({ ok: false, reason: 'self' });
  expect(setBan).not.toHaveBeenCalled();
  await run('rpban', null, '22', 'Test', 'hors', 'ligne');
  expect(setBan).toHaveBeenLastCalledWith(22, 'Test hors ligne', undefined);
  expect(await admin.executeMenuAction(3, { action: 'ban', accountId: 8, reason: 'Test' })).toEqual({ ok: true });
  expect(setBan).toHaveBeenLastCalledWith(8, 'Test', 7);
  expect(kickAccount).toHaveBeenLastCalledWith(8);
  expect(await admin.executeMenuAction(3, { action: 'unban', accountId: 8 })).toEqual({ ok: true });
  expect(setBan).toHaveBeenLastCalledWith(8, undefined, 7);
  admin.stopFlight(3);
  run('rpinvisible', 3);
  expect(admin.menuState(3)).toEqual({ noclip: false, invisible: true });
  await run('rpgroup', null, '7', 'user');
  expect(admin.menuState(3)).toBeNull();
  expect(stealth).toHaveBeenLastCalledWith(3, false);
  expect(admin.autoUnstuck(3)).toBe(true);
  expect(requestUnstuck).toHaveBeenLastCalledWith(3,expect.objectContaining({position,yaw:90}));
});

it('guards needs with health permission and resolves player IDs to characters',()=>{
 const handlers=new Map<string,Parameters<AdminCommandsPort['add']>[1]>();
 const set=vi.fn(()=>true),notice=vi.fn();
 let group='user';
 installAdminCommands({add:handlers.set.bind(handlers)},{
  player:(id:number)=>[2,7].includes(id)?{id,accountId:id,character:{id:id+100}}:undefined,
  getGroup:()=>group,notice,needs:{set}
 } as never);
 const run=(args:string)=>handlers.get('needs')!({id:2},args.split(' '));
 run('0 50');expect(set).not.toHaveBeenCalled();expect(notice).toHaveBeenCalled();
 group='admin';
 run('0 nope');expect(set).not.toHaveBeenCalled();expect(notice).toHaveBeenLastCalledWith(2,expect.stringContaining('needs '));
 run('0 50');expect(set).toHaveBeenCalledWith(102,{hunger:0,thirst:50});
 run('0 50 10 7');expect(set).toHaveBeenCalledWith(107,{hunger:0,thirst:50,cyberpsychosis:10});
 run('0 50 10 55');expect(set).toHaveBeenCalledTimes(2);
});


async function adminSetup() {
  const handlers = new Map<string, Parameters<AdminCommandsPort['add']>[1]>();
  const groups = new Map<number, AdminGroup>();
  const players = new Map([
    [3, { id: 3, accountId: 7, ext: {}, setPosition: vi.fn(), kick: vi.fn() }],
    [4, { id: 4, accountId: 9, ext: {}, setPosition: vi.fn(), kick: vi.fn() }],
  ]);
  const admin = installAdminCommands({ add: handlers.set.bind(handlers) }, {
    player: (id) => players.get(id) as never,
    getGroup: (id) => groups.get(id) ?? 'user',
    setGroup: async (id, group) => { groups.set(id, group); return true; },
    setBan: async () => true,
    kickAccount: vi.fn(),
    position: () => undefined,
    reportPosition: vi.fn(),
    unstuckSpawn: () => undefined,
    requestUnstuck: vi.fn(),
    saveUnstuck: vi.fn(),
    noclip: vi.fn(),
    stealth: () => true,
    publishStealth: vi.fn(),
    flightState: vi.fn(),
    notice: vi.fn(),
    log: vi.fn(),
  });
  await handlers.get('rpgroup')!(null, ['7', 'admin']);
  return admin;
}

it('refuses to kick an unknown player with notFound', async () => {
  expect((await adminSetup()).executeMenuAction(3, { action: 'kick', playerId: 999, reason: 'test' }))
    .toEqual({ ok: false, reason: 'notFound' });
});

it('refuses to ban the admin own account with self', async () => {
  const admin = await adminSetup();
  expect(await admin.executeMenuAction(3, { action: 'ban', accountId: 7, reason: 'x' }))
    .toEqual({ ok: false, reason: 'self' });
});

it('refuses an empty kick reason with invalid', async () => {
  expect((await adminSetup()).executeMenuAction(3, { action: 'kick', playerId: 4, reason: '  ' }))
    .toEqual({ ok: false, reason: 'invalid' });
});

it('refuses a player without the permission with forbidden', async () => {
  expect((await adminSetup()).executeMenuAction(4, { action: 'kick', playerId: 3, reason: 'test' }))
    .toEqual({ ok: false, reason: 'forbidden' });
});

it('refuses an unstuck without a valid spawn point with gameFailed', async () => {
  expect((await adminSetup()).executeMenuAction(3, { action: 'unstuck', playerId: 4 }))
    .toEqual({ ok: false, reason: 'gameFailed' });
});
