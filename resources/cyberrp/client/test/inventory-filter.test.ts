import { describe, expect, it } from 'vitest';
import { createAddFilter, createRemoveFilter, createThrowFilter, isKeptRecord } from '../src/inventory/filter';
it('addition during guard window not requested by the mirror is drop', () => {
  const f = createAddFilter({ now: () => 0, guardSeconds: 20, pickupEnabled: true });
  f.spawn();
  f.lootSignal('Items.Food_Test', 1);
  expect(f.classify('Items.Food_Test', 1)).toBe('drop');
  f.expect('Items.Food_Test', 2);
  expect(f.classify('Items.Food_Test', 1)).toBe('mirror');
  expect(f.classify('Items.Food_Test', 1)).toBe('mirror');
  expect(f.classify('Items.Food_Test', 1)).toBe('drop');
});
it('addition matching a loot signal is loot', () => {
  let now = 0;
  const f = createAddFilter({ now: () => now, guardSeconds: 20, pickupEnabled: false });
  f.spawn(); now = 21_000;
  f.lootSignal('Items.Food_Test', 2);
  expect(f.classify('Items.Food_Test', 1)).toBe('loot');
  expect(f.classify('Items.Food_Test', 1)).toBe('loot');
  expect(f.classify('Items.Food_Test', 1)).toBe('pending');
  f.lootSignal('Items.Food_Test', 1); now += 2000;
  expect(f.classify('Items.Food_Test', 1)).toBe('pending');
});
// Proposed minimal settle API: classify reserves an unsignalled addition;
// settle rechecks that addition and returns drop at its 500 ms deadline.
type SettlingFilter = ReturnType<typeof createAddFilter> & {
  settle(item: string, n: number): 'pending' | 'loot' | 'pickup' | 'drop';
};
it('an unsignalled addition waits for a late loot signal', () => {
  for (const pickupEnabled of [false, true]) {
    let now = 0;
    const f = createAddFilter({ now: () => now, guardSeconds: 20, pickupEnabled }) as SettlingFilter;
    f.spawn(); now = 20_000;
    expect(f.classify('Items.Food_Test', 2)).toBe('pending');
    now += 499;
    f.lootSignal('Items.Food_Test', 2);
    now += 1;
    expect(f.settle('Items.Food_Test', 2)).toBe('loot');
    // The late signal is consumed, not available for another addition.
    expect(f.classify('Items.Food_Test', 2)).toBe('pending');
  }
});
it('an unsignalled addition waits for a late pickup signal', () => {
  let now = 0;
  const f = createAddFilter({ now: () => now, guardSeconds: 20, pickupEnabled: true }) as SettlingFilter;
  f.spawn(); now = 20_000;
  expect(f.classify('Items.Preset_Unity_Default', 1)).toBe('pending');
  now += 499;
  f.pickupSignal('Items.Preset_Unity_Default');
  now += 1;
  expect(f.settle('Items.Preset_Unity_Default', 1)).toBe('pickup');
  expect(f.classify('Items.Preset_Unity_Default', 1)).toBe('pending');
});
it('unknown addition after the guard window is removed, not reported', () => {
  for (const pickupEnabled of [false, true]) {
    let now = 0;
    const f = createAddFilter({ now: () => now, guardSeconds: 20, pickupEnabled }) as SettlingFilter;
    f.spawn(); now = 20_000;
    expect(f.classify('Items.Unknown', 1)).toBe('pending');
    now += 499;
    // An unrelated signal must not legitimize a late kit item.
    f.lootSignal('Items.Food_Test', 1);
    f.pickupSignal('Items.Other');
    expect(f.settle('Items.Unknown', 1)).toBe('pending');
    now += 1;
    expect(f.settle('Items.Unknown', 1)).toBe('drop');
  }
});
it('removal without consume signal is not consumed', () => {
  let now = 0;
  const f = createRemoveFilter({ now: () => now });
  expect(f.classify('Items.Food_Test', -1)).toBe('other');
  expect(f.classify('Items.HandgunAmmo', -5)).toBe('ammo');
  f.consumeSignal(); now = 1000;
  expect(f.classify('Items.Food_Test', -1)).toBe('other');
  f.consumeSignal();
  expect(f.classify('Items.Food_Test', -1)).toBe('consumed');
  expect(f.classify('Items.Food_Test', -1)).toBe('other');
  f.expect('Items.HandgunAmmo', 5);
  expect(f.classify('Items.HandgunAmmo', -5)).toBe('mirror');
});
it('a removal right after a heal signal for the same item is not counted twice', () => {
  let now = 0;
  const f = createRemoveFilter({ now: () => now });
  f.healSignal('Items.FirstAidWhiffV0');
  f.consumeSignal();
  expect(f.classify('Items.Food_Test', -1)).toBe('consumed'); // another item is unaffected
  f.consumeSignal();
  now = 500;
  expect(f.classify('Items.FirstAidWhiffV0', -1)).toBe('other'); // the heal already counted it
  f.consumeSignal();
  expect(f.classify('Items.FirstAidWhiffV0', -1)).toBe('consumed'); // one removal per heal
  f.healSignal('Items.FirstAidWhiffV0');
  now = 1600;
  f.consumeSignal();
  expect(f.classify('Items.FirstAidWhiffV0', -1)).toBe('consumed'); // heal signal expired after a second
});

describe('kept records', () => {
  it('keeps the underwear the game puts on by itself, like the body', () => {
    expect(isKeptRecord('Items.Underwear_Basic_01_Top')).toBe(true);
    expect(isKeptRecord('Items.Underwear_Basic_01_Bottom')).toBe(true);
    expect(isKeptRecord('Items.PlayerWaBody')).toBe(true);
    expect(isKeptRecord('Items.Vest_02_rich_02')).toBe(false);
  });
});

describe('thrown grenades', () => {
  it('counts two signals within 500 ms once', () => {
    let now = 0;
    const f = createThrowFilter({ now: () => now });
    expect(f.accept()).toBe(true);
    now = 499;
    expect(f.accept()).toBe(false);
    now = 500;
    expect(f.accept()).toBe(true);
  });
  it('a removal right after a throw is not counted twice', () => {
    let now = 0;
    const f = createRemoveFilter({ now: () => now });
    f.healSignal('Items.GrenadeFragRegular');
    f.consumeSignal();
    now = 300;
    expect(f.classify('Items.GrenadeFragRegular', -1)).toBe('other');
  });
});

it('cancels a refused temporary add without swallowing subsequent loot', () => {
  const filter = createAddFilter({ guardSeconds: 0, pickupEnabled: true });
  filter.expect('Items.prop', 1);
  filter.unexpect('Items.prop', 1);
  filter.lootSignal('Items.prop', 1);
  expect(filter.classify('Items.prop', 1)).toBe('loot');
});
