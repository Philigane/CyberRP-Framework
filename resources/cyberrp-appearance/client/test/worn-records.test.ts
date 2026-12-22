import { describe, expect, it } from 'vitest';
import { describeTdbid, isUnknownTdbid, isWornTdbid, UNKNOWN_TDBID } from '../src/game/worn-records';

describe('isUnknownTdbid', () => {
  it('knows the id of a record the game does not know', () => {
    expect(isUnknownTdbid(UNKNOWN_TDBID)).toBe(true);
    expect(isUnknownTdbid('<TDBID:00000000:00>')).toBe(true);
    expect(isUnknownTdbid('Items.A')).toBe(false);
  });
});

describe('isWornTdbid', () => {
  it('finds the record among the TDBIDs the game says are worn', () => {
    const worn = ['Items.Q000_StreetKid_Pants', 'Items.Q000_StreetKid_TShirt'];
    expect(isWornTdbid(worn, 'Items.Q000_StreetKid_Pants')).toBe(true);
    expect(isWornTdbid(worn, 'Items.Q000_StreetKid_Shoes')).toBe(false);
  });

  it('is false when nothing is worn', () => {
    expect(isWornTdbid([], 'Items.A')).toBe(false);
  });

  it('never matches a record the game does not know', () => {
    // The record resolves to an empty hash: the garment does not exist.
    expect(isWornTdbid([UNKNOWN_TDBID], UNKNOWN_TDBID)).toBe(false);
    expect(isWornTdbid(['Items.A'], UNKNOWN_TDBID)).toBe(false);
    // An unknown TDBID in the area never matches a known record either.
    expect(isWornTdbid([UNKNOWN_TDBID], 'Items.A')).toBe(false);
  });

  it('compares the TDBIDs exactly, not the names', () => {
    // The TDBID is the identity of the item: a different spelling is a
    // different item, and the game is the only one that can tell.
    expect(isWornTdbid(['items.q000_streetkid_pants'], 'Items.Q000_StreetKid_Pants')).toBe(false);
    expect(isWornTdbid(['Items.Q000_StreetKid_Pants'], 'items.Q000_STREETKID_PANTS')).toBe(false);
    expect(isWornTdbid(['Items.Q000_StreetKid_Pants'], 'Items.Q000_StreetKid_Pants')).toBe(true);
  });
});

describe('describeTdbid', () => {
  it('names the TDBID and the name the game gives to the record', () => {
    expect(describeTdbid('Items.A', 'Items.A', 'Items.A')).toBe(
      'record Items.A, tdbid "Items.A", game name "Items.A"',
    );
  });

  it('says when the game spells the record differently', () => {
    const note = describeTdbid('Items.A', 'Items.A', 'Items.A_Alias');
    expect(note).toContain('the game spells the record differently');
    expect(note).toContain('"Items.A_Alias"');
  });
});
