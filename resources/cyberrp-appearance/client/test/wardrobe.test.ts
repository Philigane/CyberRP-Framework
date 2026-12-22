import { gamedataEquipmentArea } from '@cybermp/client-types/enums';
import { describe, expect, it } from 'vitest';
import { EQUIPMENT_AREAS, findOwnedId, tdbidOfRecord, tdbidsOfArea } from '../src/game/wardrobe';
import { isWornTdbid } from '../src/game/worn-records';

const item = (id: number, rngSeed: number) => ({
  GetID: () => ({ id, rngSeed }),
});
const idOf = (record: string) => ({ 'Items.A': 11, 'Items.B': 22 })[record] ?? 0;

/** A proxy of a game item: a new object at every read, the same TDBID. */
const proxy = (tdbid: string, rngSeed: number) => ({ tdbid, rngSeed });

describe('tdbidsOfArea', () => {
  it('reads the TDBID of every id of the area', () => {
    const area = [proxy('Items.A', 1), proxy('Items.B', 2)];
    expect(tdbidsOfArea(area, (id) => id.tdbid)).toEqual(['Items.A', 'Items.B']);
  });

  it('never compares the ids by identity', () => {
    // The game gives a new proxy at every read: two reads of the same item
    // are two objects, and both give the same TDBID.
    const first = proxy('Items.A', 987654);
    const second = proxy('Items.A', 987654);
    expect(first).not.toBe(second);
    const tdbids = tdbidsOfArea([first, second], (id) => id.tdbid);
    expect(tdbids).toEqual(['Items.A', 'Items.A']);
    expect(isWornTdbid(tdbids, 'Items.A')).toBe(true);
  });
});

describe('tdbidOfRecord', () => {
  const fromTdbid = (record: string) => ({ record });
  const getTdbid = (id: { record: string }) => id.record;

  it('asks the game for the TDBID of the record', () => {
    expect(tdbidOfRecord('Items.A', fromTdbid, getTdbid)).toBe('Items.A');
  });

  it('keeps the spelling of the game, not the one of the catalog', () => {
    // The game answers the TDBID it knows, whatever the catalog wrote.
    const gameTdbid = 'Items.A';
    const tdbid = tdbidOfRecord(
      'Items.A_alias',
      () => ({ record: gameTdbid }),
      getTdbid,
    );
    expect(tdbid).toBe('Items.A');
    expect(isWornTdbid(['Items.A'], tdbid)).toBe(true);
  });

  it('gives the unknown id for a record the game does not know', () => {
    const tdbid = tdbidOfRecord(
      'Items.Undershirt_01_old_01',
      () => ({ record: '<TDBID:00000000:00>' }),
      getTdbid,
    );
    expect(isWornTdbid(['Items.Undershirt_01_old_01'], tdbid)).toBe(false);
  });
});

describe('findOwnedId', () => {
  it('returns the owned copy with the same id, whatever its seed', () => {
    const owned = [item(11, 987654), item(22, 5)];
    expect(findOwnedId(owned, 'Items.B', idOf)).toEqual({ id: 22, rngSeed: 5 });
    expect(findOwnedId(owned, 'Items.A', idOf)?.rngSeed).toBe(987654);
  });

  it('returns undefined when the player does not own it', () => {
    expect(findOwnedId([item(11, 1)], 'Items.B', idOf)).toBeUndefined();
    expect(findOwnedId([], 'Items.A', idOf)).toBeUndefined();
  });
});

describe('EQUIPMENT_AREAS', () => {
  it('maps every garment area to its game area', () => {
    expect(EQUIPMENT_AREAS).toEqual({
      head: 'Head',
      face: 'Face',
      outer_chest: 'OuterChest',
      inner_chest: 'InnerChest',
      legs: 'Legs',
      feet: 'Feet',
      outfit: 'Outfit',
    });
  });

  it('only uses names that exist in gamedataEquipmentArea', () => {
    for (const name of Object.values(EQUIPMENT_AREAS)) {
      expect(gamedataEquipmentArea[name as keyof typeof gamedataEquipmentArea]).toBeDefined();
    }
  });
});
