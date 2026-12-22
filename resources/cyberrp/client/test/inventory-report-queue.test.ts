import { expect, it, vi } from 'vitest';
import { createReportQueue } from '../src/inventory/report-queue';
it('ammo is batched into one report with increasing seq', async () => {
  vi.useFakeTimers();
  const send = vi.fn(async () => {});
  const q = createReportQueue(send, { spawnId: 7 });
  try {
    await q.push({ kind: 'loot', item: 'Items.Food_Test', n: 1 });
    q.ammo('Items.HandgunAmmo', 3);
    q.ammo('Items.HandgunAmmo', 4);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(send).toHaveBeenNthCalledWith(2, { spawnId: 7, seq: 2, kind: 'ammoSpent', item: 'Items.HandgunAmmo', n: 7 });
    q.ammo('Items.HandgunAmmo', 2);
    await q.flush();
    expect(send).toHaveBeenNthCalledWith(3, { spawnId: 7, seq: 3, kind: 'ammoSpent', item: 'Items.HandgunAmmo', n: 2 });
    expect(send).toHaveBeenCalledTimes(3);
  } finally { await q.dispose(); vi.useRealTimers(); }
});
it('works where the runtime has no structuredClone (the CyberMP client)', async () => {
  vi.stubGlobal('structuredClone', undefined);
  const send = vi.fn(async () => {});
  const q = createReportQueue(send, { spawnId: 1 });
  try {
    const report = { kind: 'loot' as const, item: 'Items.Food_Test', n: 1 };
    await q.push(report);
    expect(send).toHaveBeenCalledWith({ spawnId: 1, seq: 1, kind: 'loot', item: 'Items.Food_Test', n: 1 });
    expect(send.mock.calls[0]![0]).not.toBe(report);
  } finally { await q.dispose(); vi.unstubAllGlobals(); }
});
