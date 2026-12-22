import { afterEach, expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { createProps } from '../src/places/props';
import { createAddFilter, createRemoveFilter } from '../src/inventory/filter';
function setup() {
  vi.useFakeTimers();
  const adds = createAddFilter({ guardSeconds: 0, pickupEnabled: true });
  const removes = createRemoveFilter();
  const events: string[] = [];
  let quantity = 0, slotted = false;
  const id = { record: 'Items.crowd_cigarette_i_stick' };
  const actor = {};
  const tx = {
    GetItemList: () => [true, quantity ? [{ GetID: () => id, GetQuantity: () => quantity }] : []],
    GetItemQuantity: () => quantity,
    GetItemInSlot: () => slotted ? { GetItemID: () => id } : undefined,
    GiveItem: vi.fn(() => { quantity++; events.push('give:' + adds.classify(id.record, 1)); return true; }),
    AddItemToSlot: vi.fn(() => { slotted = true; events.push('slot'); return true; }),
    RemoveItemFromSlot: vi.fn(() => { slotted = false; events.push('unslot'); return true; }),
    RemoveItem: vi.fn(() => { quantity--; events.push('remove:' + removes.classify(id.record, -1)); return true; }),
  };
  const inventory = {
    ready: () => true, key: () => 'copy', record: () => id.record, own: vi.fn(),
    expectAdd: (s: string) => adds.expect(s, 1), cancelAdd: (s: string) => adds.unexpect(s, 1),
    expectRemove: (s: string) => removes.expect(s, 1), cancelRemove: (s: string) => removes.unexpect(s, 1),
  };
  const meta = { setGlobal: vi.fn() };
  const mp = { meta, game: { GetPlayerObject: () => actor, gameItemID: { FromTDBID: () => id }, ScriptGameInstance: { GetTransactionSystem: () => tx } } } as unknown as MpClient;
  return { mp, inventory, props: createProps({ mp, inventory, log: vi.fn() }), tx, meta, events, actor, id };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
const record = 'Items.crowd_cigarette_i_stick', slot = 'AttachmentSlots.WeaponRight';
it('gives a temporary copy, equips after the delay, and removes it without mirror reports', async () => {
  const { props, events, meta, tx, actor, id } = setup();
  props.hold(record, slot, 500);
  expect(events).toEqual(['give:mirror']);
  await vi.advanceTimersByTimeAsync(500);
  expect(tx.AddItemToSlot).toHaveBeenCalledWith(actor, slot, id, true);
  expect(props.held()).toBe(record);
  expect(meta.setGlobal).toHaveBeenLastCalledWith('cyberrp:interactionPropRight', true);
  props.drop();
  expect(events).toEqual(['give:mirror', 'slot', 'unslot', 'remove:mirror']);
  expect(tx.RemoveItemFromSlot).toHaveBeenCalledWith(actor, slot, true, false, true);
  expect(props.held()).toBeNull();
  expect(meta.setGlobal).toHaveBeenLastCalledWith('cyberrp:interactionPropRight', false);
});
it('drops the previous copy before another hold and cancels pending attachment', async () => {
  const { props, events, tx } = setup();
  props.hold(record, slot, 500);
  props.hold(record, slot);
  await vi.advanceTimersByTimeAsync(500);
  expect(events).toEqual(['give:mirror', 'remove:mirror', 'give:mirror', 'slot']);
  expect(tx.AddItemToSlot).toHaveBeenCalledOnce();
  props.drop();
});
it('drop before the delay prevents attachment', async () => {
  const { props, tx } = setup();
  props.hold(record, slot, 500); props.drop();
  await vi.advanceTimersByTimeAsync(500);
  expect(tx.AddItemToSlot).not.toHaveBeenCalled();
});
it('rolls back a refused attachment', () => {
  const { props, tx } = setup();
  tx.AddItemToSlot.mockReturnValue(false);
  expect(() => props.hold(record, slot)).toThrow();
  expect(tx.RemoveItem).toHaveBeenCalledOnce();
  expect(props.held()).toBeNull();
});
it('rejects invalid records without dropping the existing prop', () => {
  const { props, tx } = setup();
  props.hold(record, slot);
  expect(() => props.hold('invalid', slot)).toThrow();
  expect(props.held()).toBe(record);
  expect(tx.GiveItem).toHaveBeenCalledOnce();
});
it('keeps failed removals retryable', () => {
  const { props, tx } = setup();
  props.hold(record, slot);
  tx.RemoveItem.mockReturnValueOnce(false);
  expect(() => props.drop()).toThrow('Held prop removal refused');
  expect(props.held()).toBe(record);
  props.drop();
  expect(props.held()).toBeNull();
});
it('rolls back a delayed attachment failure and clears metadata', async () => {
  const { props, tx, meta } = setup();
  tx.AddItemToSlot.mockReturnValue(false);
  props.hold(record, slot, 500);
  await vi.advanceTimersByTimeAsync(500);
  expect(tx.RemoveItem).toHaveBeenCalledOnce();
  expect(props.held()).toBeNull();
  expect(meta.setGlobal).toHaveBeenLastCalledWith('cyberrp:interactionPropRight', false);
});

it('keeps remote props off the local actor, metadata and inventory filters', () => {
  const { mp, inventory, tx, meta, id } = setup();
  const remote = { name: 'remote' } as unknown as import('@cybermp/client-types/game').gameObject;
  meta.setGlobal.mockClear();
  const add = vi.spyOn(inventory, 'expectAdd'), remove = vi.spyOn(inventory, 'expectRemove');
  const props = createProps({ mp, inventory, remote, log: vi.fn() });
  props.hold(record, slot);
  expect(tx.AddItemToSlot).toHaveBeenCalledWith(remote, slot, id, true);
  props.drop();
  expect(tx.RemoveItem).toHaveBeenCalledWith(remote, id, 1);
  expect(meta.setGlobal).not.toHaveBeenCalled();
  expect(inventory.own).not.toHaveBeenCalled();
  expect(add).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
});
