import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CyberRPServerApi, RPPlayer, InventoryEntry } from '@cyberrp/sdk/types';
import { createCigarette } from '../src/cigarette';
afterEach(() => vi.useRealTimers());
function setup() {
  const d = { enabled: () => true, leaning: () => false, seated: () => true, blocked: () => false, seconds: () => 3,
    start: vi.fn(async () => true), stop: vi.fn(), smoke: vi.fn(() => true) };
  return { d, cigarette: createCigarette(d), remove: vi.fn(() => true) };
}
describe('cigarette use', () => {
  it('consumes only after client start confirmation and ends at the configured duration', async () => {
    vi.useFakeTimers(); const { d, cigarette, remove } = setup();
    const use = cigarette.use(1, remove); expect(remove).not.toHaveBeenCalled();
    await use; expect(remove).toHaveBeenCalledOnce(); expect(d.smoke).toHaveBeenCalledWith(1, true);
    vi.advanceTimersByTime(3000); expect(d.stop).toHaveBeenCalledWith(1);
    expect(d.smoke).toHaveBeenLastCalledWith(1, false);
  });
  it('rejects leaning, vehicle and menu states, plus client combat refusal', async () => {
    const { d, cigarette, remove } = setup();
    d.leaning = () => true; d.seated = () => false; await cigarette.use(1, remove); expect(d.start).not.toHaveBeenCalled();
    d.leaning = () => false; d.seated = () => true; d.blocked = () => true; await cigarette.use(1, remove);
    d.blocked = () => false; d.start.mockResolvedValue(false); await cigarette.use(1, remove);
    expect(remove).not.toHaveBeenCalled();
  });
  it('rejects duplicate requests and rolls back if the item is no longer available', async () => {
    const { d, cigarette, remove } = setup(); remove.mockReturnValue(false);
    await Promise.all([cigarette.use(1, remove), cigarette.use(1, remove)]);
    expect(d.start).toHaveBeenCalledOnce(); expect(d.stop).toHaveBeenCalledOnce();
    expect(d.smoke).not.toHaveBeenCalledWith(1, true);
  });
  it('does not consume after the player leaves during confirmation', async () => {
    const { d, cigarette, remove } = setup();
    d.start.mockImplementation(async () => { d.seated = () => false; return true; });
    await cigarette.use(1, remove); expect(remove).not.toHaveBeenCalled(); expect(d.stop).toHaveBeenCalled();
  });
});

it('registers a stackable consumable and removes exactly the selected entry after acceptance', async () => {
  const { cigarette } = setup();
  let use!: Parameters<CyberRPServerApi['inventory']['registerUsable']>[1];
  const removeEntry = vi.fn(() => ({ ok: true as const }));
  const defineItem = vi.fn();
  const inventory = { defineItem, registerUsable: (_item: string, handler: typeof use) => { use = handler; return vi.fn(); },
    of: () => ({ removeEntry }) } as unknown as CyberRPServerApi['inventory'];
  cigarette.register({ inventory });
  expect(defineItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'cyberrp:cigarette',
    category: 'consumable', stackable: true, labels: { fr: 'Cigarette', en: 'Cigarette' } }));
  use({ id: 1 } as RPPlayer, { id: 42 } as InventoryEntry);
  expect(removeEntry).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(removeEntry).toHaveBeenCalledExactlyOnceWith(42, 1);
  cigarette.dispose();
});
it('cancels pending confirmation on disconnect without consuming', async () => {
  const { d, cigarette, remove } = setup();
  let confirm!: (value: boolean) => void;
  d.start.mockImplementation(() => new Promise(resolve => { confirm = resolve; }));
  const pending = cigarette.use(1, remove); cigarette.stop(1); confirm(true);
  await pending; expect(remove).not.toHaveBeenCalled();
});

it('charges a standing player only after successful warmup and throws on expiry', async () => {
  vi.useFakeTimers();
  const { d, cigarette, remove } = setup();
  d.seated = () => false;
  d.start.mockResolvedValueOnce(false);
  expect(await cigarette.use(1, remove)).toBe(false);
  expect(remove).not.toHaveBeenCalled();
  const pending = cigarette.use(1, remove);
  expect(remove).not.toHaveBeenCalled();
  expect(await pending).toBe(true);
  expect(remove).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(3000);
  expect(d.smoke).toHaveBeenLastCalledWith(1, false);
});

it('ends a standing session on seating and cancels its expiry timer', async () => {
  vi.useFakeTimers();
  const { d, cigarette, remove } = setup();
  d.seated = () => false;
  expect(await cigarette.use(1, remove)).toBe(true);
  d.seated = () => true;
  cigarette.reconcilePlayer(1);
  vi.advanceTimersByTime(6000);
  expect(d.stop).toHaveBeenCalledOnce();
  expect(d.smoke).toHaveBeenLastCalledWith(1, false);
});
it('does not charge if the player leans during warmup', async () => {
  const { d, cigarette, remove } = setup();
  d.seated = () => false;
  d.start.mockImplementation(async () => { d.leaning = () => true; return true; });
  expect(await cigarette.use(1, remove)).toBe(false);
  expect(remove).not.toHaveBeenCalled();
});

it('refuses a disabled cigarette before starting and rechecks before charging', async () => {
  const { d, cigarette, remove } = setup();
  d.enabled = () => false;
  expect(await cigarette.use(1, remove)).toBe(false);
  expect(d.start).not.toHaveBeenCalled();
  d.enabled = () => true;
  const pending = cigarette.use(1, remove);
  d.enabled = () => false;
  expect(await pending).toBe(false);
  expect(remove).not.toHaveBeenCalled();
});
