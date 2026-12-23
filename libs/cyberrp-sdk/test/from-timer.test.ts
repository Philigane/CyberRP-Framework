import { describe, expect, test, vi } from 'vitest';
import { fromTimer } from '../src/from-timer';
import { createCyberRP, type CyberRPServerApi, type JsonValue, type MpLike, type RPPlayer } from '../src/server';

const microtasks = async () => { for (let i = 0; i < 20; i++) await null; };

describe('fromTimer', () => {
  test('starts the work from a timer, not from the call nor its microtasks', async () => {
    const run = vi.fn(async () => 'done');
    const answer = fromTimer(run);
    await microtasks();
    expect(run).not.toHaveBeenCalled();
    expect(await answer).toBe('done');
  });

  test('passes on a value, a rejection and a throw', async () => {
    expect(await fromTimer(() => 3)).toBe(3);
    await expect(fromTimer(async () => { throw new Error('later'); })).rejects.toThrow('later');
    await expect(fromTimer(() => { throw new Error('now'); })).rejects.toThrow('now');
  });
});

test('a server callback starts from a timer: started in the call of the core, its answer could arrive as null', async () => {
  const player = { id: 1, isValid: () => true } as unknown as RPPlayer;
  let run!: (player: RPPlayer, data: JsonValue) => Promise<JsonValue>;
  const scoped = {
    callbacks: { register: (_name: string, handler: typeof run) => { run = handler; return () => {}; } },
  } as unknown as CyberRPServerApi;
  const mp: MpLike = {
    events: {
      on: () => {},
      emit: (event, ...args) => {
        if (event === 'cyberrp:handshake') args[2]({ ok: true, handle: { api: scoped, forOwner: () => scoped, releaseOwner: async () => {} } });
      },
    },
    resources: { getCurrentName: () => 'my-res' },
  };
  const handler = vi.fn(async (who: RPPlayer, data: JsonValue) => ({ id: who.id, data }));
  createCyberRP(mp).callbacks.register('ask', handler);

  const answer = run(player, 'x');
  await microtasks();
  expect(handler).not.toHaveBeenCalled();
  expect(await answer).toEqual({ id: 1, data: 'x' });
});
