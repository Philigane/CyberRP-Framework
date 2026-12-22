import { expect, it, vi } from 'vitest';
import type { MpClient } from '@cybermp/client-types';
import { installHeadSync } from '../src/game/head-sync';

it('waits for the world, batches recipes, hides during preview and reuses removed records', () => {
  vi.useFakeTimers();
  try {
    let ready = false, paused = false;
    const slots = new Map([['AttachmentSlots.Head', 'Items.Balaclava_01_basic_01'], ['AttachmentSlots.Face', 'Items.Balaclava_01_basic_02']]);
    class Mesh { Toggle = vi.fn(); }
    const made: Mesh[] = [];
    const player = { GetEntityID: () => ({ hash: 1 }), AddComponent: (c: Mesh) => made.push(c), ReassembleWithComponents: vi.fn() };
    let stop!: () => void;
    const game = {
      GetPlayerObject: () => player, entSkinnedMeshComponent: Mesh, entSkinningBinding: class {}, entHardTransformBinding: class {},
      gameItemID: { GetTDBID: (item: { id: string }) => item.id },
      redResourceReferenceScriptToken: { FromString: (s: string) => s, GetHash: (s: string) => s.includes('pma') ? 42n : 43n },
      ScriptGameInstance: { GetTransactionSystem: () => ({
        GetItemInSlot: (_: unknown, slot: string) => slots.has(slot) && { GetItemID: () => ({ id: slots.get(slot) }) },
      }) },
    };
    const mp = { game, events: { on: (_: string, fn: () => void) => { stop = fn; } } } as unknown as MpClient;
    installHeadSync(mp, () => ready, () => paused, () => 'male', vi.fn());
    vi.advanceTimersByTime(2000);
    expect(made).toHaveLength(0);
    ready = true; vi.advanceTimersByTime(1500);
    expect(made).toHaveLength(2);
    expect(made[0]).toMatchObject({ name: 'cyberrp_head_Head_0', mesh: 42n, chunkMask: 18446744073709551615n,
      skinning: { bindName: 'root' }, parentTransform: { bindName: 'root' } });
    expect(player.ReassembleWithComponents).toHaveBeenCalledTimes(1);
    slots.delete('AttachmentSlots.Head'); vi.advanceTimersByTime(500);
    expect(made[0]!.Toggle).toHaveBeenLastCalledWith(false);
    slots.set('AttachmentSlots.Head', 'Items.Balaclava_01_basic_01'); vi.advanceTimersByTime(500);
    expect(made[0]!.Toggle).toHaveBeenLastCalledWith(true);
    paused = true; vi.advanceTimersByTime(500);
    expect(made[1]!.Toggle).toHaveBeenLastCalledWith(false);
    paused = false; vi.advanceTimersByTime(1500);
    expect(made).toHaveLength(2);
    stop(); vi.advanceTimersByTime(2000);
    expect(made[0]!.Toggle).toHaveBeenLastCalledWith(false);
    expect(vi.getTimerCount()).toBe(0);
  } finally { vi.useRealTimers(); }
});
