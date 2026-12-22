import { beforeAll, describe, expect, it, vi } from 'vitest';

type Handler = (context: { data?: unknown; packet: { source: { env: unknown } } }) => unknown;
type Procedure = { '~crpc': { handler: Handler[] } };

describe('router: inventoryScreen browser orders', () => {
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
    const screen = { close: vi.fn(), names: vi.fn(() => ({})), ctrl: vi.fn(), vview: vi.fn(async (on: boolean) => on), vviewAllowed: vi.fn(() => true) };
    const router = build({} as Parameters<typeof build>[0], () => {}, undefined, undefined, undefined, undefined, undefined, screen);
    const run = (name: 'ctrl' | 'vview' | 'vviewAllowed', source: unknown, data?: unknown) =>
      ((router.inventoryScreen[name] as unknown as Procedure)['~crpc'].handler[0] as Handler)({ data, packet: { source: { env: source } } });
    return { screen, run };
  }

  it('calls ctrl once for a browser packet and ignores the server', () => {
    const { screen, run } = setup();
    run('ctrl', env.BROWSER);
    expect(screen.ctrl).toHaveBeenCalledTimes(1);
    run('ctrl', env.SERVER);
    expect(screen.ctrl).toHaveBeenCalledTimes(1);
  });

  it('answers the V view request with the resulting state, from the browser only', async () => {
    const { screen, run } = setup();
    await expect(run('vview', env.BROWSER, true)).resolves.toBe(true);
    expect(screen.vview).toHaveBeenCalledExactlyOnceWith(true);
    await expect(run('vview', env.SERVER, false)).resolves.toBe(false);
    expect(screen.vview).toHaveBeenCalledTimes(1);
  });

  it('answers whether the V view is allowed, false for a non-browser source', () => {
    const { screen, run } = setup();
    expect(run('vviewAllowed', env.BROWSER)).toBe(true);
    expect(run('vviewAllowed', env.SERVER)).toBe(false);
    expect(screen.vviewAllowed).toHaveBeenCalledTimes(1);
  });
});
