import { expect, it, vi } from 'vitest';
import { createStealthVisibility } from '../src/stealth-visibility';

it('hides only the server-selected remote player and releases its effects on stream-out', () => {
  const events = new Map<string, (...args: number[]) => void>();
  const hide = vi.fn();
  const toggle = vi.fn();
  const disableCollision = vi.fn();
  const enableCollision = vi.fn();
  const entity = {
    GetComponents: () => [{ IsEnabled: () => true, TemporaryHide: hide }],
    FindComponentByType: (type: string) =>
      type === 'gameTargetingComponent' ? { IsEnabled: () => true, Toggle: toggle } : undefined,
    DisableCollision: disableCollision,
    EnableCollision: enableCollision,
  };
  const resolve = vi.fn(({ hash }: { hash: number }) => hash === 20 ? entity : undefined);
  const mp = {
    events: { on: events.set.bind(events) },
    network: { getLocalPlayerId: () => 1, getPlayerGameId: (id: number) => id * 10 },
    game: { entEntityID: class {}, ScriptGameInstance: { FindEntityByID: resolve } },
  } as unknown as Parameters<typeof createStealthVisibility>[0];
  const controller = createStealthVisibility(mp, vi.fn());
  try {
    controller.setHidden([1, 2]);
    expect(resolve).toHaveBeenCalledExactlyOnceWith({ hash: 20 });
    expect(hide).toHaveBeenCalledExactlyOnceWith(true);
    expect(disableCollision).toHaveBeenCalledOnce();
    expect(toggle).toHaveBeenLastCalledWith(false);

    events.get('remotePlayerStreamOut')!(2, 20);
    expect(hide).toHaveBeenLastCalledWith(false);
    expect(enableCollision).toHaveBeenCalledOnce();
    expect(toggle).toHaveBeenLastCalledWith(true);

    events.get('remotePlayerStreamIn')!(2, 20);
    expect(hide).toHaveBeenLastCalledWith(true);
  } finally {
    controller.setHidden([]);
  }
  expect(hide).toHaveBeenLastCalledWith(false);
});

it('keeps hiding the parts a remote reassembly adds after the first pass', () => {
  vi.useFakeTimers();
  const events = new Map<string, (...args: number[]) => void>();
  const first = { IsEnabled: () => true, TemporaryHide: vi.fn() };
  const added = { IsEnabled: () => true, TemporaryHide: vi.fn() };
  const parts = [first];
  const entity = {
    GetComponents: () => parts,
    FindComponentByType: () => undefined,
    DisableCollision: vi.fn(),
    EnableCollision: vi.fn(),
  };
  const mp = {
    events: { on: events.set.bind(events) },
    network: { getLocalPlayerId: () => 1, getPlayerGameId: (id: number) => id * 10 },
    game: { entEntityID: class {}, ScriptGameInstance: { FindEntityByID: () => entity } },
  } as unknown as Parameters<typeof createStealthVisibility>[0];
  const controller = createStealthVisibility(mp, vi.fn());
  try {
    controller.setHidden([2]);
    expect(first.TemporaryHide).toHaveBeenLastCalledWith(true);
    parts.push(added); // the remote reveal reassembled the puppet with new mesh parts
    vi.advanceTimersByTime(600);
    expect(added.TemporaryHide).toHaveBeenLastCalledWith(true);
    controller.setHidden([]);
    expect(first.TemporaryHide).toHaveBeenLastCalledWith(false);
    expect(added.TemporaryHide).toHaveBeenLastCalledWith(false);
  } finally {
    controller.setHidden([]);
    vi.useRealTimers();
  }
});
