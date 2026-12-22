import { describe, expect, it } from 'vitest';
import { gamedataMappinVariant } from '@cybermp/client-types/enums';
import type { MpClient } from '@cybermp/client-types';
import { HOLO_KINDS, type HoloPinKind } from '../../shared/holo-map';
import { VARIANTS, completePins, variantStats, pinKind, readNativePins, staticLabel } from '../src/holo-map/pins';
import worldPoints from '../../shared/world-map-points.json';

describe('pinKind', () => {
  it('maps the custom position variant to custom', () => {
    expect(pinKind(gamedataMappinVariant.CustomPositionVariant)).toBe('custom');
  });

  it('gives every drawn kind at least one variant', () => {
    const kinds = new Set<HoloPinKind>();
    for (let v = 0; v < gamedataMappinVariant.Count; v += 1) {
      const kind = pinKind(v);
      if (kind) kinds.add(kind);
    }
    const expected = HOLO_KINDS;
    expect([...kinds].sort()).toEqual([...expected].sort());
  });

  it('maps only the remote player variant to player, quest pins to quest', () => {
    expect(pinKind(gamedataMappinVariant.CPO_RemotePlayerVariant)).toBe('player');
    expect(pinKind(gamedataMappinVariant.DefaultQuestVariant)).toBe('quest');
  });

  it('classifies aim markers', () => {
    expect(pinKind(gamedataMappinVariant.AimVariant)).toBe('danger');
  });
});

describe('readNativePins', () => {
  const pin = (id: number, variant: number, active = true) => ({
    IsActive: () => active,
    GetNewMappinID: () => ({ value: id }),
    GetVariant: () => variant,
    GetWorldPosition: () => ({ x: id, y: 2, z: 3, w: 1 }),
  });
  const mp = (pins: unknown[]) =>
    ({ game: { ScriptGameInstance: { GetMappinSystem: () => ({ GetAllMappins: () => pins }) } } }) as unknown as MpClient;

  it('keeps active drawn pins and leaves out ours', () => {
    const pins = readNativePins(
      mp([
        pin(1, gamedataMappinVariant.ServicePointBarVariant),
        pin(2, gamedataMappinVariant.CustomPositionVariant),
        pin(3, gamedataMappinVariant.ServicePointBarVariant, false),
        pin(4, gamedataMappinVariant.AimVariant),
      ]),
      2,
    );
    expect(pins).toEqual([{ id: '1', x: 1, y: 2, z: 3, kind: 'bar' }, {id:'4',x:4,y:2,z:3,kind:'danger'}]);
  });

  it('skips the position of inactive pins', () => {
    const touched: string[] = [];
    const skipped = new Proxy(pin(5, gamedataMappinVariant.AimVariant, false), {
      get(target, name: string) {
        touched.push(name);
        return target[name as keyof typeof target];
      },
    });
    expect(readNativePins(mp([skipped]))).toEqual([]);
    expect(touched).toEqual(['GetVariant','IsActive']);
  });

  it('attaches the label the lookup gives for a pin id', () => {
    const labels = new Map([[1, { fr: 'Distributeur', en: 'ATM' }]]);
    const pins = readNativePins(
      mp([pin(1, gamedataMappinVariant.ServicePointDropPointVariant), pin(2, gamedataMappinVariant.ServicePointBarVariant)]),
      undefined,
      id => labels.get(id),
    );
    expect(pins).toEqual([
      { id: '1', x: 1, y: 2, z: 3, kind: 'atm', label: { fr: 'Distributeur', en: 'ATM' } },
      { id: '2', x: 2, y: 2, z: 3, kind: 'bar' },
    ]);
  });
});

it('explicitly assigns every enum value once, independently of fallback',()=>{
  const values=Object.values(gamedataMappinVariant).filter(v=>typeof v==='number');
  expect(Object.values(VARIANTS).flat().sort()).toEqual(values.sort());
  expect(pinKind(99999)).toBe('other');
});
it('adds missing terminals once and honours server masks',()=>{
  const pins=completePins([],[]);
  expect(pins.length).toBeGreaterThan(100);
  expect(completePins(pins,[])).toHaveLength(pins.length);
  expect(completePins(pins,['travel']).some(p=>p.kind==='travel')).toBe(false);
});
describe('static world points', () => {
  const ripperdoc = { id: 'service_points/std_arr_rippdoc_01', variant: 'ServicePointRipperdocVariant', position: { x: 100, y: 200, z: 10 } };
  const bar = { id: 'service_points/x_bar', variant: 'ServicePointBarVariant', position: { x: 500, y: 500, z: 5 } };
  const pinsOf = (native: Parameters<typeof completePins>[0], hidden: HoloPinKind[], statics: typeof worldPoints) =>
    completePins(native, hidden, statics).filter(p => p.kind !== 'travel');

  it('adds each static point with the kind of its variant and a label', () => {
    expect(pinsOf([], [], [ripperdoc])).toEqual([
      { id: 'wp:service_points/std_arr_rippdoc_01', x: 100, y: 200, z: 10, kind: 'medical', label: staticLabel('ServicePointRipperdocVariant') },
    ]);
    expect(staticLabel('ServicePointRipperdocVariant')).toEqual({ fr: 'Charcudoc', en: 'Ripperdoc' });
  });

  it('leaves out the kinds the server hides', () => {
    expect(pinsOf([], ['medical'], [ripperdoc, bar]).map(p => p.kind)).toEqual(['bar']);
  });

  it('keeps the live native pin of the same kind within 10 m and gives it the static label', () => {
    const native = { id: '7', x: 103, y: 204, z: 10, kind: 'medical' as const };
    const pins = pinsOf([native], [], [ripperdoc]);
    expect(pins).toHaveLength(1);
    expect(pins[0]).toMatchObject({ id: '7', label: { en: 'Ripperdoc' } });
    // a native pin of another kind at the same place does not replace it
    expect(pinsOf([{ ...native, kind: 'bar' }], [], [ripperdoc])).toHaveLength(2);
  });

  it('gives each pin its own label object (the CyberMP bridge refuses an object seen twice as circular)', () => {
    const native = { id: '7', x: 103, y: 204, z: 10, kind: 'medical' as const };
    const pins = completePins([native], [], [ripperdoc, { ...ripperdoc, id: 'b', position: { x: 900, y: 900, z: 0 } }]);
    const labels = pins.map(p => p.label).filter(Boolean);
    expect(new Set(labels).size).toBe(labels.length);
    const seen = new Set<object>();
    const walk = (o: unknown) => { if (typeof o !== 'object' || o === null) return; expect(seen.has(o)).toBe(false); seen.add(o); for (const v of Object.values(o)) walk(v); };
    walk(completePins([], [], worldPoints));
  });

  it('classifies every point of world-map-points.json by a known variant', () => {
    expect(worldPoints.length).toBeGreaterThan(400);
    const unknown = worldPoints.filter(p => !(p.variant in gamedataMappinVariant));
    expect(unknown).toEqual([]);
    const kinds = new Set(pinsOf([], [], worldPoints).map(p => p.kind));
    for (const kind of ['shop', 'medical', 'bar', 'home', 'contract', 'garage', 'service'] as const) expect(kinds).toContain(kind);
  });
});
it('counts active and inactive by variant',()=>{
  const sample=(active:boolean)=>({GetVariant:()=>1,IsActive:()=>active});
  expect(variantStats([sample(true),sample(false)])).toEqual([{variant:1,total:2,active:1}]);
});
