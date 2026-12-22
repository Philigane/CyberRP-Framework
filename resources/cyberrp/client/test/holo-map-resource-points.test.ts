import { describe, expect, it, vi } from 'vitest';
import { gamedataMappinVariant } from '@cybermp/client-types/enums';
import { MAP_POINT_ICONS, type MapPoint, type MapPointDef } from '../../shared/holo-map';
import { createResourcePoints, variantOf } from '../src/holo-map/resource-points';
import { pinKind } from '../src/holo-map/pins';

const point = (key: string, x = 1, icon: MapPoint['icon'] = 'atm'): MapPoint =>
  ({ key, position: { x, y: 2, z: 3 }, icon, label: { fr: 'Distributeur', en: 'ATM' } });

function setup() {
  let next = 100;
  const registered = new Map<number, MapPointDef>();
  const port = {
    registerPoint: vi.fn((def: MapPointDef) => { registered.set(++next, def); return next; }),
    unregister: vi.fn((id: number) => { registered.delete(id); }),
  };
  return { port, registered, points: createResourcePoints(port) };
}

describe('resource points', () => {
  it('registers new points', () => {
    const { port, registered, points } = setup();
    points.set([point('bank/a'), point('shop/b', 5, 'shop')]);
    expect(port.registerPoint).toHaveBeenCalledTimes(2);
    expect([...registered.values()].map(d => d.icon).sort()).toEqual(['atm', 'shop']);
  });

  it('keeps unchanged points without registering them again', () => {
    const { port, points } = setup();
    points.set([point('bank/a'), point('shop/b')]);
    points.set([point('bank/a'), point('shop/b')]);
    expect(port.registerPoint).toHaveBeenCalledTimes(2);
    expect(port.unregister).not.toHaveBeenCalled();
  });

  it('unregisters removed points and re-registers changed ones', () => {
    const { port, registered, points } = setup();
    points.set([point('bank/a'), point('shop/b'), point('bar/c')]);
    points.set([point('bank/a'), point('shop/b', 9)]);
    expect(port.unregister).toHaveBeenCalledTimes(2);
    expect(port.registerPoint).toHaveBeenCalledTimes(4);
    expect([...registered.values()].map(d => d.position.x).sort()).toEqual([1, 9]);
  });

  it('clear unregisters every point, and a later set registers them again', () => {
    const { port, registered, points } = setup();
    points.set([point('bank/a'), point('shop/b')]);
    points.clear();
    expect(port.unregister).toHaveBeenCalledTimes(2);
    expect(registered.size).toBe(0);
    points.set([point('bank/a')]);
    expect(port.registerPoint).toHaveBeenCalledTimes(3);
  });

  it('one failing registration does not stop the others', () => {
    const { port, points } = setup();
    port.registerPoint.mockImplementationOnce(() => { throw new Error('boom'); });
    points.set([point('bank/a'), point('shop/b')]);
    expect(port.registerPoint).toHaveBeenCalledTimes(2);
    // the failed one is tried again on the next set
    points.set([point('bank/a'), point('shop/b')]);
    expect(port.registerPoint).toHaveBeenCalledTimes(3);
  });
});

describe('variantOf', () => {
  it('maps resource icons to native approximations', () => {
    for (const icon of MAP_POINT_ICONS) {
      expect(pinKind(variantOf(icon))).toBe(icon === 'generic' ? 'quest' : icon === 'garage' ? 'vehicle' : icon);
    }
  });

  it('gives native variants', () => {
    expect(variantOf('bar')).toBe(gamedataMappinVariant.ServicePointBarVariant);
  });

  it('finds the label by native id and forgets it with the point', () => {
    const { points } = setup();
    points.set([point('bank/a')]);
    expect(points.labelOf(101)).toEqual({ fr: 'Distributeur', en: 'ATM' });
    expect(points.labelOf(999)).toBeUndefined();
    points.set([]);
    expect(points.labelOf(101)).toBeUndefined();
  });
});
