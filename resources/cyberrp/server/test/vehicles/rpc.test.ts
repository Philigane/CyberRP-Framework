import { expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } }; });
import { procedure, type RpcRouter } from '@cybermp/rpc-router/server';
import { MpEnv, type RpcServerContext } from '@cybermp/rpc-server';
import { buildRouter } from '../../src/rpc/router';
import type { RpcHandlers } from '../../src/rpc/handlers';
import { vehiclePlateSchema, trunkTakeSchema, trunkPutSchema } from '../../src/rpc/schema';

it('bounds trunk selections and validates plate formats', () => {
  expect(vehiclePlateSchema.safeParse('NC-1234-AA').success).toBe(true);
  expect(vehiclePlateSchema.safeParse('bad').success).toBe(false);
  expect(trunkTakeSchema.safeParse({ plate: 'NC-1234-AA', itemRowId: 1, n: 1 }).success).toBe(true);
  expect(trunkTakeSchema.safeParse({ plate: 'NC-1234-AA', itemRowId: 1, n: -1 }).success).toBe(false);
  expect(trunkPutSchema.safeParse({ plate: 'NC-1234-AA', entryId: -1, n: 1 }).success).toBe(true);
  expect(trunkPutSchema.safeParse({ plate: 'NC-1234-AA', entryId: 0, n: 1 }).success).toBe(false);
});
it('accepts destruction reports only from the client and trunk operations only from the browser', () => {
  const destroyedReport = vi.fn(); const trunk = { open: vi.fn(), take: vi.fn(), put: vi.fn(), close: vi.fn() };
  const h = { vehicles: { destroyedReport, trunk } } as unknown as RpcHandlers;
  const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const tree = buildRouter(r, h).vehicles;
  const report = tree.destroyedReport['~crpc'].handler[0]!;
  const context = (env: MpEnv, data?: unknown) => ({ packet: { source: { env } }, player: { id: 8 }, data });
  expect(() => report(context(MpEnv.BROWSER, 5) as never, async () => {})).toThrow(/source/);
  report(context(MpEnv.CLIENT, 5) as never, async () => {}); expect(destroyedReport).toHaveBeenCalledWith(8, 5);
  for (const [name, data, args] of [
    ['open', 'NC-1234-AA', [8, 'NC-1234-AA']],
    ['take', { plate: 'NC-1234-AA', itemRowId: 2, n: 3 }, [8, 'NC-1234-AA', 2, 3]],
    ['put', { plate: 'NC-1234-AA', entryId: 4, n: 1 }, [8, 'NC-1234-AA', 4, 1]],
    ['close', undefined, [8]],
  ] as const) {
    const handler = tree.trunk[name]['~crpc'].handler[0]!;
    expect(() => handler(context(MpEnv.CLIENT, data) as never, async () => {})).toThrow(/source/);
    handler(context(MpEnv.BROWSER, data) as never, async () => {});
    expect(trunk[name]).toHaveBeenCalledWith(...args);
  }
});
