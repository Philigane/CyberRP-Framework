import { describe, expect, it } from 'vitest';
import { weaponAmmo } from '../../src/inventory/mirror';

describe('weaponAmmo', () => {
  it('keeps the explicit preset families', () => {
    expect(weaponAmmo('Items.Preset_Lexington_Default')).toBe('Items.HandgunAmmo');
    expect(weaponAmmo('Items.Preset_MA70_Default')).toBe('Items.RifleAmmo');
    expect(weaponAmmo('Items.Legendary_Zhuo_Eight_Star')).toBe('Items.ShotgunAmmo');
  });
  it('falls back on the admin catalog category for the other firearms', () => {
    expect(weaponAmmo('Items.Preset_Kappa_Default')).toBe('Items.HandgunAmmo');
    expect(weaponAmmo('Items.Preset_Palica_Default')).toBe('Items.ShotgunAmmo');
  });
  it('gives SMGs rifle ammunition, like the game', () => {
    expect(weaponAmmo('Items.Preset_Pulsar_Default')).toBe('Items.RifleAmmo');
  });
  it('never authorizes ammunition for melee weapons or unknown records', () => {
    expect(weaponAmmo('Items.Preset_Baseball_Bat_Default')).toBeUndefined();
    expect(weaponAmmo('Items.Nothing_Known')).toBeUndefined();
  });
});
