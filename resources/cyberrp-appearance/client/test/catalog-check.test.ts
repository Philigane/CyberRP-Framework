import { describe, expect, it } from 'vitest';
import { catalogRecords, checkCatalog, isNullTdbid } from '../src/catalog-check';
import shipped from '../../cyberrp-appearance.config.json';
import { fittingRecords } from '../src/game/puppet-wardrobe';

describe('startup check of the garment catalog', () => {
  it('lists every record of the wardrobes and default outfits once', () => {
    const records = catalogRecords({
      outfits: { a: [{ record: 'Items.A' }, { record: 'Items.B' }], b: [{ record: 'Items.A' }] },
      defaultOutfit: { a: ['Items.B', 'Items.C'] },
    });
    expect(records).toEqual(['Items.A', 'Items.B', 'Items.C']);
  });

  it('recognises the id the game gives to a record that does not exist', () => {
    expect(isNullTdbid('<TDBID:00000000:00>')).toBe(true);
    expect(isNullTdbid('<TDBID:1A2B3C4D:1C>')).toBe(false);
    expect(isNullTdbid(0)).toBe(true);
    expect(isNullTdbid(123456)).toBe(false);
  });

  it('logs the unknown records and returns them', () => {
    const logs: string[] = [];
    const unknown = checkCatalog(['Items.A', 'Items.B', 'Items.C'], (r) => r !== 'Items.B', (m) => logs.push(m));
    expect(unknown).toEqual(['Items.B']);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('1 of 3');
    expect(logs[0]).toContain('Items.B');
  });

  it('logs one ok line when every record is known', () => {
    const logs: string[] = [];
    expect(checkCatalog(['Items.A'], () => true, (m) => logs.push(m))).toEqual([]);
    expect(logs[0]).toContain('all 1');
  });

  it('counts a record whose check throws as unknown', () => {
    const logs: string[] = [];
    const unknown = checkCatalog(
      ['Items.A'],
      () => {
        throw new Error('boom');
      },
      (m) => logs.push(m),
    );
    expect(unknown).toEqual(['Items.A']);
  });

  it('the shipped catalog has no placeholder record left', () => {
    const records = catalogRecords(shipped);
    expect(records.length).toBeGreaterThan(0);
    expect(records.filter((r) => /_(arasaka|militech|ncpd|maelstrom|valentinos|tyger_claws|voodoo_boys|sixth_street|animals|mox|aldecaldos)_\d\d$/.test(r))).toEqual([]);
  });
});

it('checks the shared catalog only when enabled, without duplicates', () => {
  const fittable = fittingRecords();
  const curated = catalogRecords({ ...shipped, allGarments: false }, fittable);
  const records = catalogRecords(shipped, fittable);
  expect(records).toEqual([...new Set([...curated, ...fittable])]);
  expect(records.length).toBeGreaterThan(curated.length);
});
