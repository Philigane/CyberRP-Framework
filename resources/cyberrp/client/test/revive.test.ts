import { expect, it } from 'vitest';
import { reviveMax, healthConfirmed, healthTarget } from '../src/revive';

it('restores a fraction of maximum and requires a standing character', () => {
  expect(healthTarget(240, 0.25)).toBe(60);
  expect(healthTarget(240, 1)).toBe(240);
  expect(healthConfirmed(60.05, 240, 0.25, false)).toBe(true);
  expect(healthConfirmed(240, 240, 0.25, false)).toBe(false);
  expect(healthConfirmed(61, 240, 0.25, false)).toBe(true);
  expect(healthConfirmed(61.01, 240, 0.25, false)).toBe(false);
  expect(healthConfirmed(242, 240, 1, false)).toBe(true);
  expect(healthConfirmed(59.9, 240, 0.25, false)).toBe(true);
  expect(healthConfirmed(59.8, 240, 0.25, false)).toBe(false);
  expect(healthConfirmed(Infinity, 240, 0.25, false)).toBe(false);
  expect(healthConfirmed(60, 240, 0.25, true)).toBe(false);
  expect(healthConfirmed(239.95, 240, 1, false)).toBe(true);
});
it('uses the pool, known health and base value in that order', () => {
  expect(reviveMax(200, 150)).toBe(200);
  expect(reviveMax(NaN, 150)).toBe(150);
  expect(reviveMax(0)).toBe(100);
});
