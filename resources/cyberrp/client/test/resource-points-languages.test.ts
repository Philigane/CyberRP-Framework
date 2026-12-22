import { describe, expect, it, vi } from 'vitest';
import type { MapPointDef } from '../../shared/holo-map';
import { createResourcePoints } from '../src/holo-map/resource-points';

describe('resource point labels', () => {
  it('keep every language the server sent', () => {
    const defs: MapPointDef[] = [];
    const points = createResourcePoints({
      registerPoint: vi.fn((def: MapPointDef) => { defs.push(def); return defs.length; }),
      unregister: vi.fn(),
    });
    points.set([
      { key: 'a', position: { x: 1, y: 2, z: 3 }, icon: 'atm', label: { fr: 'Distributeur', en: 'ATM', de: 'Geldautomat' } },
      { key: 'b', position: { x: 4, y: 2, z: 3 }, icon: 'bar', label: { de: 'Kneipe' } },
    ]);
    expect(defs.map((d) => d.label)).toEqual([
      { fr: 'Distributeur', en: 'ATM', de: 'Geldautomat' },
      { de: 'Kneipe' },
    ]);
  });
});
