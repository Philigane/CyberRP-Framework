import { it, expect } from 'vitest';
import { starveTarget, viewChanged, hudOptions, needsShown } from './model';
const show = { hunger: true, thirst: false, cyberpsychosis: false };
const view = { health: 80, stamina: 40, hunger: 0, thirst: 55, cyberpsychosis: 10, show };
it('subtracts percentage points with a floor at zero', () => {
  expect(starveTarget(50, 0.01)).toBe(49);
  expect(starveTarget(0.5, 0.02)).toBe(0);
});
it('only sends visible changes', () => {
  expect(viewChanged(view, { ...view })).toBe(false);
  expect(viewChanged(view, { ...view, stamina: 41 })).toBe(true);
  expect(viewChanged(null, view)).toBe(true);
  expect(viewChanged(view, null)).toBe(true);
  expect(viewChanged(null, null)).toBe(false);
  expect(viewChanged(view, { ...view, show: { ...show, thirst: true } })).toBe(true);
});
it('shows a need icon only past its threshold, or all while revealing', () => {
  const limits = { showBelow: 30, psychosisShowFrom: 25 };
  const at = (hunger: number, thirst: number, cyberpsychosis: number, reveal = false) =>
    needsShown({ hunger, thirst, cyberpsychosis }, limits, reveal);
  expect(at(29, 100, 0)).toEqual({ hunger: true, thirst: false, cyberpsychosis: false });
  expect(at(30, 0, 24)).toEqual({ hunger: false, thirst: true, cyberpsychosis: false });
  expect(at(100, 100, 25)).toEqual({ hunger: false, thirst: false, cyberpsychosis: true });
  expect(at(100, 100, 0, true)).toEqual({ hunger: true, thirst: true, cyberpsychosis: true });
});
it('masks only health and stamina while enabled', () => {
  const base = { healthbar: true, stamina_oxygen: true, minimap: true };
  expect(hudOptions(base, true)).toEqual({ healthbar: false, stamina_oxygen: false, minimap: true });
  expect(hudOptions(base, false)).toEqual(base);
});
