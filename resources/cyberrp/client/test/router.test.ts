import { beforeAll, describe, expect, it } from 'vitest';

type Procedure = { '~crpc': { method: string } };

describe('client router', () => {
  let procedures: [string, Procedure][];
  let on: string;

  beforeAll(async () => {
    const noop = () => {};
    (globalThis as { mp?: unknown }).mp = {
      events: { on: noop, onServer: noop, onCef: noop, emit: noop, emitServer: noop, emitCef: noop },
    };
    // the rpc libraries look for the `mp` global when they load
    on = (await import('@cybermp/rpc-client')).RpcApplyType.ON;
    const { buildClientRouter } = await import('../src/rpc/router');
    const handlers = new Proxy({}, { get: () => noop }) as Parameters<typeof buildClientRouter>[0];
    procedures = Object.entries(buildClientRouter(handlers).cyberrp) as [string, Procedure][];
  });

  it('listens to every server order as a trigger', () => {
    expect(procedures.length).toBeGreaterThan(0);
    for (const [name, procedure] of procedures) {
      expect([name, procedure['~crpc'].method]).toEqual([name, on]);
    }
  });
});
