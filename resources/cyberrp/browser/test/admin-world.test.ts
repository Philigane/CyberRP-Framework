import { describe, expect, it } from 'vitest';
import { clampRadius, countToRemove, formatDistance, formatTime, type WorldEntityRow } from '../src/components/admin-world-model';

const row = (kind: WorldEntityRow['kind']): WorldEntityRow =>
  ({ id: 1, kind, label: 'x', distance: 1, createdBy: null, createdAt: 0 });

describe('admin world model', () => {
  it('countToRemove counts only checked kinds', () => {
    const rows = [row('bag'), row('bag'), row('vehicle'), row('prop')];
    expect(countToRemove(rows, { bag: true, vehicle: false, prop: false })).toBe(2);
    expect(countToRemove(rows, { bag: true, vehicle: true, prop: true })).toBe(4);
    expect(countToRemove(rows, { bag: false, vehicle: false, prop: false })).toBe(0);
  });
  it('formatDistance rounds to the meter', () => {
    expect(formatDistance(3.4)).toBe('3 m');
    expect(formatDistance(3.5)).toBe('4 m');
  });
  it('clampRadius keeps 1..200', () => {
    expect(clampRadius('500')).toBe(200);
    expect(clampRadius('-3')).toBe(1);
    expect(clampRadius('abc')).toBe(50);
    expect(clampRadius('75')).toBe(75);
  });
  it('formatTime gives local HH:MM', () => {
    const at = new Date(2026, 0, 1, 9, 5).getTime();
    expect(formatTime(at)).toBe('09:05');
  });
});

import { canRemoveAll } from '../src/components/admin-world-model';

describe('canRemoveAll', () => {
  const all = { bag: true, vehicle: true, prop: true };
  const none = { bag: false, vehicle: false, prop: false };
  const rows = [row('bag')];
  it('is true when kinds checked, count > 0 and radius matches loaded', () => {
    expect(canRemoveAll(rows, all, '50', 50)).toBe(true);
  });
  it('is false for every other case', () => {
    expect(canRemoveAll(rows, none, '50', 50)).toBe(false);
    expect(canRemoveAll(rows, { ...none, prop: true }, '50', 50)).toBe(false);
    expect(canRemoveAll([], all, '50', 50)).toBe(false);
    expect(canRemoveAll(rows, all, '60', 50)).toBe(false);
    expect(canRemoveAll(rows, all, '50', undefined)).toBe(false);
  });
});
