import { expect, it, vi } from 'vitest';
import { createInventoryRpc } from '../../src/inventory/rpc';
import { HOLSTER_DEFAULT, HOLSTER_CHOICES, effectiveHolster, HOLSTER_SLOTS, holsterChoice, holsterSpot } from '../../src/inventory/holster';
import { uiActionSchema } from '../../src/inventory/schemas';
import { setup } from './harness';

it('reads only known holster slots', () => {
  for (const slot of HOLSTER_SLOTS) expect(holsterChoice({ holster: slot })).toBe(slot);
  for (const metadata of [null, undefined, {}, { holster: 'unknown' }, { holster: 1 }]) expect(holsterChoice(metadata)).toBeNull();
});

it('patches and merges per-item metadata and pushes the mirror', async () => {
  const h = await setup();
  h.api.of(1).add('Items.Preset_Unity_Default', 1);
  const entryId = h.api.of(1).list()[0]!.id;
  const mirror = vi.fn();
  const rpc = createInventoryRpc(h.service, h.config, { mirror, changed: vi.fn() }, h.world);
  rpc.action(1, { action: 'equip', entryId, slot: 1 });
  rpc.ready(1);
  const set = (slot: 'hipLeft' | 'hipRight') => rpc.action(1, { action: 'holster', entryId, slot });
  const metadata = () => h.api.of(1).list()[0]!.metadata;
  expect(set('hipLeft').result).toEqual({ ok: true });
  expect(metadata()).toEqual({ holster: 'hipLeft' });
  expect(mirror.mock.lastCall?.[1].weapons[0].holster).toBe('hipLeft');
  h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: entryId, metadata: { custom: 'kept', holster: 'hipLeft' } }], 'ui');
  expect(set('hipRight').result).toEqual({ ok: true });
  expect(metadata()).toEqual({ custom: 'kept', holster: 'hipRight' });
  expect(mirror.mock.lastCall?.[1].weapons[0].holster).toBe('hipRight');
  await h.service.drain(1);
});

it('rejects missing entries and non-weapons without patching them', async () => {
  const h = await setup();
  h.api.of(1).add('Items.FirstAidWhiffV0', 1);
  const rpc = createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() }, h.world);
  const entryId = h.api.of(1).list()[0]!.id;
  for (const id of [entryId, 99999]) {
    expect(rpc.action(1, { action: 'holster', entryId: id, slot: 'hipLeft' }).result)
      .toEqual({ ok: false, reason: 'inventory.invalidAction' });
  }
  expect(h.api.of(1).list()[0]!.metadata).toBeNull();
  await h.service.drain(1);
});

it('maps tilted and straight back choices to their physical spots', () => {
  expect(HOLSTER_SLOTS.map(holsterSpot)).toEqual([
    'bladeBack', 'hipLeft', 'hipRight', 'leftBack', 'rightBack', 'leftBack', 'rightBack', 'lowerBack',
  ]);
});

it.each([
  ['hipRight', 'hipRight', 'hipLeft'],
  ['backLeftTilted', 'backLeftStraight', 'backRightTilted'],
  ['backRightStraight', 'backRightTilted', 'backLeftTilted'],
] as const)('keeps conflicting choices unchanged unless explicitly swapped to %s', async (slot, previous, different) => {
  const h = await setup();
  for (const item of ['Items.Preset_Unity_Default', 'Items.Preset_Katana_Default', 'Items.Preset_Lexington_Default', 'Items.Preset_Copperhead_Default']) {
    h.api.of(1).add(item, 1);
  }
  const [pistol, katana, unequipped, other] = h.api.of(1).list();
  const mirror = vi.fn();
  const rpc = createInventoryRpc(h.service, h.config, { mirror, changed: vi.fn() }, h.world);
  rpc.action(1, { action: 'equip', entryId: pistol!.id, slot: 1 });
  rpc.action(1, { action: 'equip', entryId: other!.id, slot: 2 });
  rpc.action(1, { action: 'equip', entryId: katana!.id, slot: 3 });
  h.service.inventoryInternal.mutate(1, [pistol!, unequipped!, other!].map(e => ({
    kind: 'patch' as const, id: e.id, metadata: { holster: e.id === other!.id ? different : previous },
  })), 'ui');
  rpc.ready(1);
  expect(rpc.action(1, { action: 'holster', entryId: katana!.id, slot }).result).toEqual({ ok: true });
  const metadata = (id: number) => h.api.of(1).list().find(e => e.id === id)!.metadata;
  expect(metadata(pistol!.id)).toEqual({ holster: previous });
  expect(metadata(katana!.id)).toEqual({ holster: slot });
  expect(metadata(unequipped!.id)).toEqual({ holster: previous });
  expect(metadata(other!.id)).toEqual({ holster: different });
  expect(mirror).toHaveBeenCalledTimes(1);
  h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: pistol!.id, metadata: { custom: 'kept', holster: previous } }], 'ui');
  mirror.mockClear();
  rpc.action(1, { action: 'holster', entryId: katana!.id, slot, swap: { entryId: pistol!.id, slot: different } });
  expect(metadata(pistol!.id)).toEqual({ custom: 'kept', holster: different });
  expect(metadata(katana!.id)).toEqual({ holster: slot });
  expect(mirror).toHaveBeenCalledTimes(1);
  await h.service.drain(1);
});

it.each(HOLSTER_CHOICES.rifle)('keeps a rifle on %s when a katana moves to its own back spot', async (slot) => {
  const h = await setup();
  h.api.of(1).add('Items.Preset_Katana_Default', 1);
  h.api.of(1).add('Items.Preset_Copperhead_Default', 1);
  const [katana, rifle] = h.api.of(1).list();
  const rpc = createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() }, h.world);
  rpc.action(1, { action: 'equip', entryId: katana!.id, slot: 1 });
  rpc.action(1, { action: 'equip', entryId: rifle!.id, slot: 2 });
  rpc.action(1, { action: 'holster', entryId: rifle!.id, slot });
  expect(rpc.action(1, { action: 'holster', entryId: katana!.id, slot: 'back' }).result).toEqual({ ok: true });
  expect(h.api.of(1).list().find(e => e.id === rifle!.id)!.metadata).toEqual({ holster: slot });
  expect(h.api.of(1).list().find(e => e.id === katana!.id)!.metadata).toEqual({ holster: 'back' });
  expect(holsterSpot('back')).not.toBe(holsterSpot(slot));
  await h.service.drain(1);
});

it('uses the family default for missing or incompatible choices', () => {
  for (const family of ['pistol', 'blade', 'rifle'] as const) {
    expect(effectiveHolster(family, null)).toBe(HOLSTER_DEFAULT[family]);
    for (const slot of HOLSTER_SLOTS) expect(effectiveHolster(family, slot))
      .toBe(HOLSTER_CHOICES[family].includes(slot) ? slot : HOLSTER_DEFAULT[family]);
  }
});
it('requires a valid slot and validates optional swap fields', () => {
  for (const slot of [null, undefined, 'unknown']) expect(uiActionSchema.safeParse({ action: 'holster', entryId: 1, slot }).success).toBe(false);
  for (const swap of [{ entryId: 0, slot: 'hipLeft' }, { entryId: 2, slot: null }, { entryId: 2 }])
    expect(uiActionSchema.safeParse({ action: 'holster', entryId: 1, slot: 'hipRight', swap }).success).toBe(false);
  expect(uiActionSchema.safeParse({ action: 'holster', entryId: 1, slot: 'hipRight' }).success).toBe(true);
});
it('rejects invalid swap targets without changing either entry', async () => {
  const h = await setup();
  for (const item of ['Items.Preset_Unity_Default', 'Items.Preset_Katana_Default', 'Items.FirstAidWhiffV0']) h.api.of(1).add(item, 1);
  const [weapon, unequipped, consumable] = h.api.of(1).list();
  const rpc = createInventoryRpc(h.service, h.config, { mirror: vi.fn(), changed: vi.fn() }, h.world);
  rpc.action(1, { action: 'equip', entryId: weapon!.id, slot: 1 });
  h.service.inventoryInternal.mutate(1, [{ kind: 'patch', id: consumable!.id, equipSlot: '2' }], 'ui');
  const before = h.api.of(1).list();
  for (const entryId of [99999, unequipped!.id, consumable!.id, weapon!.id]) {
    expect(rpc.action(1, { action: 'holster', entryId: weapon!.id, slot: 'hipLeft', swap: { entryId, slot: 'hipRight' } }).result)
      .toEqual({ ok: false, reason: 'inventory.invalidAction' });
    expect(h.api.of(1).list()).toEqual(before);
  }
  await h.service.drain(1);
});
