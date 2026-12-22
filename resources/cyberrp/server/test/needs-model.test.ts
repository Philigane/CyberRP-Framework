import { it, expect } from 'vitest';
import {
  parseNeeds,
  decay,
  restoreFor,
  applyDelta,
  starveFraction,
  wakeFloor,
  roundNeeds,
} from '../src/needs/model';
const cfg = {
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
};
const n = { hunger: 100, thirst: 100, cyberpsychosis: 0 };
it('repairs persisted values independently', () => {
  for (const bad of [undefined, null, 'broken', []]) expect(parseNeeds(bad)).toEqual(n);
  expect(parseNeeds({ hunger: '12', thirst: NaN, cyberpsychosis: 250 })).toEqual({
    ...n,
    cyberpsychosis: 100,
  });
  expect(parseNeeds({ hunger: -5 })).toEqual({ ...n, hunger: 0 });
});
it('decays without rounding or changing cyberpsychosis', () => {
  const next = decay({ ...n, cyberpsychosis: 17 }, cfg, 10);
  expect(next.hunger).toBeCloseTo(100 - 1000 / 10800, 9);
  expect(next.thirst).toBeCloseTo(100 - 1000 / 7200, 9);
  expect(next.cyberpsychosis).toBe(17);
  expect(decay({ ...n, hunger: 0.01 }, cfg, 10).hunger).toBe(0);
});
it('applies overrides instead of default meals', () => {
  expect(restoreFor('Items.FoodBurger', cfg)).toEqual({ hunger: 30 });
  expect(restoreFor('Items.Drink1', cfg)).toEqual({ thirst: 30 });
  for (const item of ['Items.HealthBooster', 'cyberrp:cigarette', 'toString'])
    expect(restoreFor(item, cfg)).toBeUndefined();
  expect(restoreFor('Items.FoodBurger', { ...cfg, items: { 'Items.FoodBurger': { thirst: -20 } } })).toEqual({
    thirst: -20,
  });
  expect(applyDelta({ ...n, hunger: 90 }, { hunger: 30 })).toEqual(n);
});
it('counts empty gauges, floors only low values and rounds for transport', () => {
  expect(starveFraction(n, cfg)).toBe(0);
  expect(starveFraction({ ...n, hunger: 0 }, cfg)).toBe(0.01);
  expect(starveFraction({ ...n, hunger: 0, thirst: 0 }, cfg)).toBe(0.02);
  expect(wakeFloor({ ...n, hunger: 10, thirst: 80 }, cfg)).toEqual({ ...n, hunger: 50, thirst: 80 });
  expect(roundNeeds({ ...n, hunger: 33.4, thirst: 33.6 })).toEqual({ ...n, hunger: 33, thirst: 34 });
});
