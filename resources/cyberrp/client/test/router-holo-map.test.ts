import { beforeAll, describe, expect, it, vi } from 'vitest';

type Handler = (context: { data?: unknown; packet: { source: { env: unknown } } }) => unknown;
type Schema = { '~standard': { validate(value: unknown): { issues?: unknown[] } | Promise<{ issues?: unknown[] }> } };
type Procedure = { '~crpc': { handler: Handler[]; inputSchema?: Schema } };

describe('router: holoMap browser orders', () => {
  let build: typeof import('../src/rpc/router').buildClientRouter;
  let env: typeof import('@cybermp/rpc-client').MpEnv;

  beforeAll(async () => {
    const noop = () => {};
    // the rpc libraries look for the `mp` global when they load
    (globalThis as { mp?: unknown }).mp = {
      events: { on: noop, onServer: noop, onCef: noop, emit: noop, emitServer: noop, emitCef: noop },
    };
    env = (await import('@cybermp/rpc-client')).MpEnv;
    build = (await import('../src/rpc/router')).buildClientRouter;
  });

  function setup() {
    const screen = { close: vi.fn(), ctrl: vi.fn(), setDestination: vi.fn(), clearDestination: vi.fn() };
    const router = build({} as Parameters<typeof build>[0], () => {}, undefined, undefined, undefined, undefined, undefined, undefined, undefined, screen);
    const procedure = (name: keyof typeof screen) => router.holoMap[name] as unknown as Procedure;
    const run = (name: keyof typeof screen, source: unknown, data?: unknown) =>
      procedure(name)['~crpc'].handler[0]({ data, packet: { source: { env: source } } });
    return { screen, procedure, run };
  }

  it('rejects a destination that is not finite', async () => {
    const schema = setup().procedure('setDestination')['~crpc'].inputSchema;
    if (!schema) throw new Error('setDestination has no input schema');
    expect((await schema['~standard'].validate({ x: Number.NaN, y: 0, z: 0 })).issues).toBeTruthy();
    expect((await schema['~standard'].validate({ x: Number.POSITIVE_INFINITY, y: 0, z: 0 })).issues).toBeTruthy();
    expect((await schema['~standard'].validate({ x: 1, y: 2, z: 3 })).issues).toBeUndefined();
  });

  it('forwards every order from the browser', () => {
    const { screen, run } = setup();
    run('close', env.BROWSER);
    run('ctrl', env.BROWSER);
    run('setDestination', env.BROWSER, { x: 1, y: 2, z: 3 });
    run('clearDestination', env.BROWSER);
    expect(screen.close).toHaveBeenCalledTimes(1);
    expect(screen.ctrl).toHaveBeenCalledTimes(1);
    expect(screen.setDestination).toHaveBeenCalledExactlyOnceWith({ x: 1, y: 2, z: 3 });
    expect(screen.clearDestination).toHaveBeenCalledTimes(1);
  });

  it('calls nothing when the source is not the browser', () => {
    const { screen, run } = setup();
    run('close', env.SERVER);
    run('ctrl', env.SERVER);
    run('setDestination', env.SERVER, { x: 1, y: 2, z: 3 });
    run('clearDestination', env.CLIENT);
    for (const fn of Object.values(screen)) expect(fn).not.toHaveBeenCalled();
  });
});
