import { it, expect, vi } from 'vitest';
import { createNeedsService } from '../src/needs/service';
const full = { hunger: 100, thirst: 100, cyberpsychosis: 0 };
function fixture(enabled = true) {
  let tick = () => {};
  const data = new Map<string, unknown>();
  const meta = {
    get: <T>(k: string) => data.get(k) as T | undefined,
    set: (k: string, v: unknown) => {
      data.set(k, v);
    },
  };
  const deps = {
    config: {
      ...{
        enabled: true,
        hud: true,
        tickSeconds: 10,
        hungerHours: 3,
        thirstHours: 2,
        eatRestore: 30,
        drinkRestore: 30,
        starveDamage: 0.01,
        wakeValue: 50,
        showBelow: 30,
        psychosisShowFrom: 25,
        items: {},
      },
      enabled,
    },
    players: () => [2, 7],
    player: (id: number) => (id === 2 ? { characterId: 9, meta } : undefined),
    byCharacter: (cid: number) => (cid === 9 ? 2 : undefined),
    setInterval: vi.fn((fn: () => void) => {
      tick = fn;
      return 3;
    }),
    clearInterval: vi.fn(),
    isDown: vi.fn(() => false),
    sendState: vi.fn(),
    starve: vi.fn(),
    emit: vi.fn(),
    log: vi.fn(),
  };
  const service = createNeedsService(deps);
  service.loaded(2);
  service.start();
  return { ...deps, service, tick: () => tick(), meta };
}
it('writes full precision, sends only rounded changes and stops its timer', () => {
  const f = fixture();
  expect(f.meta.get('needs')).toEqual(full);
  expect(f.sendState).toHaveBeenCalledExactlyOnceWith(2, full);
  f.tick();
  expect(f.service.get(9)?.hunger).toBeLessThan(100);
  expect(f.sendState).toHaveBeenCalledOnce();
  for (let i = 0; i < 3; i++) f.tick();
  expect(f.sendState).toHaveBeenLastCalledWith(2, { ...full, thirst: 99 });
  expect(f.emit).not.toHaveBeenCalled();
  f.service.stop();
  expect(f.clearInterval).toHaveBeenCalledWith(3);
});
it.each(['down', 'off', 'dropped'])('skips %s players', (mode) => {
  const f = fixture(mode !== 'off');
  f.service.set(9, { hunger: 0 });
  if (mode === 'down') f.isDown.mockReturnValue(true);
  if (mode === 'dropped') f.service.dropped(2);
  f.sendState.mockClear();
  f.tick();
  expect(f.meta.get('needs')).toEqual({ ...full, hunger: 0 });
  expect(f.starve).not.toHaveBeenCalled();
  expect(f.sendState).not.toHaveBeenCalled();
});
it('charges per empty gauge even without a rounded change', () => {
  const f = fixture();
  f.service.set(9, { hunger: 0 });
  f.tick();
  expect(f.starve).toHaveBeenCalledWith(2, 0.01);
  f.service.set(9, { thirst: 0 });
  f.tick();
  expect(f.starve).toHaveBeenLastCalledWith(2, 0.02);
});
it('updates the correct character via items and SDK', () => {
  const f = fixture();
  expect(f.service.set(8, { hunger: 0 })).toBe(false);
  expect(f.service.add(8, 'thirst', 5)).toBe(false);
  f.service.set(9, { hunger: 50, cyberpsychosis: 105 });
  f.service.itemUsed(2, 'Items.FoodBurger');
  const n = { hunger: 80, thirst: 100, cyberpsychosis: 100 };
  expect(f.emit).toHaveBeenLastCalledWith('needs:changed', { characterId: 9, ...n });
  expect(f.sendState).toHaveBeenLastCalledWith(2, n);
  f.service.itemUsed(2, 'unknown');
  expect(f.emit).toHaveBeenCalledTimes(2);
  expect(f.service.add(9, 'thirst', -110)).toBe(true);
  expect(f.service.get(9)?.thirst).toBe(0);
});
it.each(['timeout', 'abandon', 'revived'] as const)('handles %s', (reason) => {
  const f = fixture();
  f.service.set(9, { hunger: 10, thirst: 80 });
  f.service.death(9, reason);
  expect(f.service.get(9)).toEqual({ hunger: reason === 'revived' ? 10 : 50, thirst: 80, cyberpsychosis: 0 });
});

it('ignores a late disconnect belonging to a replaced character',()=>{
 const f=fixture();
 f.service.dropped(2,8);
 expect(f.service.get(9)).toEqual(full);
});
