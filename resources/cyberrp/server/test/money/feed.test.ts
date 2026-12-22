import { expect, it, vi } from 'vitest';
import type { MachineView } from '../../../shared/money';
import { createMachineFeed } from '../../src/money/feed';
import { buttonSchema, machineFeedItemSchema, machineViewSchema, pressSchema } from '../../src/money/schemas';
import type { Machine } from '../../src/money/machines';

const machine = (id: string, x: number, over: Partial<Machine> = {}): Machine =>
  ({ id, source: 'placed', role: 'atm', enabled: true, model: 'm', x, y: 0, z: 0, yaw: 0, dimension: 0, ...over });
const idle: MachineView = { screen: 'idle', role: 'atm' };

function setup() {
  const state = {
    machines: [machine('pl:1', 10), machine('pl:2', 500)],
    views: new Map<string, { view: MachineView; user: number | null }>(),
    pos: new Map<number, { x: number; y: number; z: number }>([[1, { x: 0, y: 0, z: 0 }], [2, { x: 5, y: 0, z: 0 }]]),
    players: [1, 2],
  };
  const send = vi.fn();
  const feed = createMachineFeed({
    machines: () => state.machines,
    view: id => state.views.get(id) ?? { view: idle, user: null },
    players: () => state.players, position: id => state.pos.get(id), dimension: () => 0, radius: 60, send,
  });
  return { state, send, feed };
}

it('sends only the machines within the radius, once, then nothing while unchanged', () => {
  const { send, feed } = setup();
  feed.tick();
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0]![1].map((i: { id: string }) => i.id)).toEqual(['pl:1']);
  feed.tick();
  feed.dirty([]);
  expect(send).toHaveBeenCalledTimes(2);
});

it('resends when a view changes and gives both nearby players the same view', () => {
  const { state, send, feed } = setup();
  feed.tick();
  send.mockClear();
  state.views.set('pl:1', { view: { screen: 'scan', role: 'atm', name: 'Jackie', endsAt: 5 }, user: 1 });
  feed.dirty(['pl:1']);
  expect(send).toHaveBeenCalledTimes(2);
  const [a, b] = [send.mock.calls.find(c => c[0] === 1)![1][0], send.mock.calls.find(c => c[0] === 2)![1][0]];
  expect(a.view).toEqual(b.view);
  expect([a.mine, b.mine]).toEqual([true, false]);
});

it('never puts a player id in the payload', () => {
  const { state, send, feed } = setup();
  state.views.set('pl:1', { view: idle, user: 2 });
  feed.tick();
  for (const [, items] of send.mock.calls) {
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(['id', 'mine', 'model', 'source', 'view', 'x', 'y', 'yaw', 'z']);
      expect(machineFeedItemSchema.safeParse(item).success).toBe(true);
    }
  }
});

it('follows a player who walks into range and skips disabled machines', () => {
  const { state, send, feed } = setup();
  feed.tick();
  send.mockClear();
  state.pos.set(1, { x: 480, y: 0, z: 0 });
  feed.tick();
  expect(send).toHaveBeenCalledWith(1, [expect.objectContaining({ id: 'pl:2' })]);
  state.machines[1]!.enabled = false;
  feed.tick();
  expect(send).toHaveBeenLastCalledWith(1, []);
});

it('arrived resends and forget drops the memory', () => {
  const { send, feed } = setup();
  feed.tick();
  send.mockClear();
  feed.arrived(1);
  expect(send).toHaveBeenCalledTimes(1);
  feed.forget(1);
  feed.tick();
  expect(send).toHaveBeenCalledTimes(2);
});

it('validates press input', () => {
  for (const b of ['start', 'key:7', 'key:clear', 'row:2:withdraw', 'tab:company']) expect(buttonSchema.safeParse(b).success).toBe(true);
  for (const b of ['key:10', 'row:x:close', 'row:1:steal', '', 'START', 5]) expect(buttonSchema.safeParse(b).success).toBe(false);
  const ok = { machineId: 'pl:1', button: 'start', seq: 3 };
  expect(pressSchema.safeParse(ok).success).toBe(true);
  for (const bad of [{ ...ok, seq: -1 }, { ...ok, seq: 1.5 }, { ...ok, seq: Infinity }, { ...ok, machineId: 'x'.repeat(65) }, { ...ok, button: 'nope' }]) {
    expect(pressSchema.safeParse(bad).success).toBe(false);
  }
});

it.each([['duty:on', true], ['duty:off', true], ['duty:x', false]])('validates duty button %s', (button, accepted) => {
  expect(buttonSchema.safeParse(button).success).toBe(accepted);
  expect(pressSchema.safeParse({ machineId: 'device:1', button, seq: 1 }).success).toBe(accepted);
});

it('accepts and preserves the duty terminal view', () => {
  const view: MachineView = { screen: 'terminal', role: 'org', terminal: {
    kind: 'duty', title: 'NCPD', heading: 'Hors service', detail: 'Prenez votre service pour utiliser ce terminal',
    take: 'Prendre mon service', cancel: 'Annuler',
  } };
  expect(machineViewSchema.parse(view)).toEqual(view);
});

it('preserves the optional end of duty label on a terminal list', () => {
  const terminal = { kind: 'list' as const, title: 'NCPD', heading: 'Membres', tabs: [], rows: [], first: 0, more: false, empty: 'Rien' };
  const view: MachineView = { screen: 'terminal', role: 'org', terminal: { ...terminal, dutyOff: 'Fin de service' } };
  expect(machineViewSchema.parse(view)).toEqual(view);
  expect(machineViewSchema.parse({ ...view, terminal })).toEqual({ ...view, terminal });
});
