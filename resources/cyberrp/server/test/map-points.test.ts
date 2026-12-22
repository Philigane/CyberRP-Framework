import { describe, expect, it, vi } from 'vitest';
import type { MapPoint, MapPointDef } from '../../shared/holo-map';
import { MAX_MAP_POINTS, createMapPoints } from '../src/map/points';

const def = (icon: MapPointDef['icon'] = 'atm', x = 1): MapPointDef =>
  ({ position: { x, y: 2, z: 3 }, icon, label: { fr: 'Distributeur', en: 'ATM' } });

describe('map points', () => {
  it('setPoint twice with the same id replaces the point', () => {
    const points = createMapPoints(() => {});
    const bank = points.forOwner('bank');
    bank.setPoint('a', def('atm', 1));
    bank.setPoint('a', def('counter', 5));
    expect(points.all()).toEqual([{ key: 'bank/a', ...def('counter', 5) }]);
  });

  it('two owners with the same id coexist', () => {
    const points = createMapPoints(() => {});
    points.forOwner('bank').setPoint('a', def());
    points.forOwner('shop').setPoint('a', def('shop'));
    expect(points.all().map(p => p.key).sort()).toEqual(['bank/a', 'shop/a']);
  });

  it('removePoint removes only that point of the owner', () => {
    const points = createMapPoints(() => {});
    points.forOwner('bank').setPoint('a', def());
    points.forOwner('bank').setPoint('b', def());
    points.forOwner('shop').setPoint('a', def());
    points.forOwner('bank').removePoint('a');
    expect(points.all().map(p => p.key).sort()).toEqual(['bank/b', 'shop/a']);
  });

  it('releaseOwner removes the owner\'s points', () => {
    const points = createMapPoints(() => {});
    points.forOwner('bank').setPoint('a', def());
    points.forOwner('bank').setPoint('b', def());
    points.forOwner('shop').setPoint('a', def());
    points.releaseOwner('bank');
    expect(points.all().map(p => p.key)).toEqual(['shop/a']);
  });

  it('onChange fires with the full list on every change, not on a no-op', () => {
    const onChange = vi.fn<(all: MapPoint[]) => void>();
    const points = createMapPoints(onChange);
    points.forOwner('bank').setPoint('a', def());
    points.forOwner('shop').setPoint('b', def('bar'));
    expect(onChange).toHaveBeenLastCalledWith([
      { key: 'bank/a', ...def() }, { key: 'shop/b', ...def('bar') },
    ]);
    points.forOwner('bank').setPoint('a', def());
    points.forOwner('bank').removePoint('missing');
    points.releaseOwner('nobody');
    expect(onChange).toHaveBeenCalledTimes(2);
    points.releaseOwner('shop');
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenLastCalledWith([{ key: 'bank/a', ...def() }]);
  });

  it('keeps a copy of the definition', () => {
    const points = createMapPoints(() => {});
    const d = def();
    points.forOwner('bank').setPoint('a', d);
    d.position.x = 99;
    expect(points.all()[0]!.position.x).toBe(1);
  });

  it('throws on an invalid definition and keeps the previous point', () => {
    const onChange = vi.fn();
    const points = createMapPoints(onChange);
    const bank = points.forOwner('bank');
    bank.setPoint('a', def());
    expect(() => bank.setPoint('a', { ...def(), icon: 'casino' } as never)).toThrow();
    expect(() => bank.setPoint('a', def('atm', Number.NaN))).toThrow();
    expect(() => bank.setPoint('a', def('atm', Number.POSITIVE_INFINITY))).toThrow();
    expect(() => bank.setPoint('a', { ...def(), label: { fr: '', en: 'ATM' } })).toThrow();
    expect(() => bank.setPoint('a', { ...def(), label: { fr: 'x'.repeat(65), en: 'ATM' } })).toThrow();
    expect(() => bank.setPoint('', def())).toThrow();
    expect(points.all()).toEqual([{ key: 'bank/a', ...def() }]);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('accepts a 64 character label', () => {
    const points = createMapPoints(() => {});
    expect(() => points.forOwner('bank').setPoint('a', { ...def(), label: { fr: 'x'.repeat(64), en: 'y' } })).not.toThrow();
  });
  it('refuses a new point past MAX_MAP_POINTS, but still replaces one at the cap', () => {
    const onChange = vi.fn();
    const points = createMapPoints(onChange);
    const bank = points.forOwner('bank');
    for (let i = 0; i < MAX_MAP_POINTS; i += 1) bank.setPoint('p' + i, def());
    expect(() => points.forOwner('shop').setPoint('extra', def())).toThrow();
    expect(points.all()).toHaveLength(MAX_MAP_POINTS);
    expect(onChange).toHaveBeenCalledTimes(MAX_MAP_POINTS);
    bank.setPoint('p0', def('bar'));
    expect(points.all()).toHaveLength(MAX_MAP_POINTS);
    expect(points.all()[0]).toEqual({ key: 'bank/p0', ...def('bar') });
  });

  it('removePoint validates the id', () => {
    const points = createMapPoints(() => {});
    expect(() => points.forOwner('bank').removePoint('')).toThrow();
    expect(() => points.forOwner('bank').removePoint('x'.repeat(65))).toThrow();
  });
});
