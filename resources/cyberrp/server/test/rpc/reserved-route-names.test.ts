import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as { mp?: unknown }).mp ??= { isServer: () => true, events: { on() {}, emit() {}, onClient() {}, onCef() {}, emitClient() {}, emitCef() {} } }; });
import { createRouterClient } from '@cybermp/rpc-router/client';
import { procedure, type RpcRouter } from '@cybermp/rpc-router/server';
import { MpEnv, type RpcServerContext } from '@cybermp/rpc-server';
import { clientContract } from '../../src/rpc/client';
import { buildRouter } from '../../src/rpc/router';
import type { RpcHandlers } from '../../src/rpc/handlers';

/**
 * The router client proxy answers `call` and `trigger` itself at every depth:
 * a procedure named `call` is unreachable (`x.sdk.call.call(...)` runs
 * `Function.prototype.call` on the `sdk` caller, sends method "sdk" and drops
 * the timeout). Lot 3 callbacks used that name and timed out after 20 s.
 */
const reserved = new Set(['call', 'trigger']);

function reservedPaths(tree: unknown, path: string[] = []): string[] {
  if (!tree || typeof tree !== 'object' || '~crpc' in tree) return [];
  return Object.entries(tree).flatMap(([key, child]) => [
    ...(reserved.has(key) ? [[...path, key].join('.')] : []),
    ...reservedPaths(child, [...path, key]),
  ]);
}

describe('rpc route names', () => {
  it('no client procedure is named call or trigger', () => {
    expect(reservedPaths(clientContract)).toEqual([]);
  });

  it('no server procedure is named call or trigger', () => {
    const handlers = new Proxy({}, { get: () => () => undefined }) as RpcHandlers;
    const r = { procedure: procedure.context<RpcServerContext>() } as RpcRouter<RpcServerContext>;
    expect(reservedPaths(buildRouter(r, handlers))).toEqual([]);
  });

  it('the sdk callback reaches its route with the callback timeout', () => {
    const rawCall = vi.fn(async () => '"ok"');
    const fake = createRouterClient<typeof clientContract, MpEnv.SERVER, MpEnv.CLIENT, number>({
      rpc: { name: 'cyberrp', rawCall, rawTrigger: vi.fn() } as never,
      targetEnv: MpEnv.CLIENT,
    });
    const input = { owner: 'probe', name: 'uitest', payload: 'null' };
    void fake.sdk.invoke.call(7, input, undefined, { timeout: 5000 });
    const [packet, options] = rawCall.mock.calls[0] as unknown as [
      { method: string; data: unknown; target: { remote: unknown } },
      unknown,
    ];
    expect([packet.method, packet.data, packet.target.remote, options]).toEqual(['sdk.invoke', input, 7, { timeout: 5000 }]);
  });
});
