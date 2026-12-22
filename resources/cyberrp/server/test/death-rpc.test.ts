import { expect, it, vi } from 'vitest';
vi.hoisted(() => {
  (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {} } };
});
import { procedure, type RpcRouter } from '@cybermp/rpc-router/server';
import { MpEnv, type RpcServerContext } from '@cybermp/rpc-server';
import { buildRouter } from '../src/rpc/router';
import type { RpcHandlers } from '../src/rpc/handlers';
it('accepts only client death requests for the sender', async () => {
  const death = { down: vi.fn(), abandon: vi.fn(), fallRescue: vi.fn() };
  const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
  const routes = buildRouter(r, { death } as unknown as RpcHandlers).death;
  for (const key of ['down', 'abandon', 'fallRescue'] as const) {
    const handler = routes[key]['~crpc'].handler[0]!;
    const call = (env: MpEnv) =>
      handler({ packet: { source: { env } }, player: { id: 3 } } as never, async () => {});
    await expect(Promise.resolve().then(() => call(MpEnv.BROWSER))).rejects.toThrow();
    expect(death[key]).not.toHaveBeenCalled();
    await call(MpEnv.CLIENT);
    expect(death[key]).toHaveBeenCalledWith(3);
  }
});
