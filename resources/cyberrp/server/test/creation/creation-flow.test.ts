import type { CreationStepDef } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { DraftAutosave, startDraftPurge } from '../../src/creation/draft-autosave';
import { StepRegistry } from '../../src/creation/step-registry';
import { identitySchema } from '../../src/creation/core-steps';
import { makeExtraStep, makeHarness, validIdentity } from './harness';

describe('StepRegistry', () => {
  it('orders by order then id and refuses duplicates', () => {
    const r = new StepRegistry();
    const s = (id: string, order: number) => makeExtraStep(undefined, { id, order });
    r.register(s('b', 5), 'x');
    r.register(s('a', 5), 'x');
    r.register(s('c', 1), 'y');
    expect(r.ordered().map((d) => d.id)).toEqual(['c', 'a', 'b']);
    expect(() => r.register(s('a', 9), 'z')).toThrow();
    r.unregisterOwner('x');
    expect(r.ordered().map((d) => d.id)).toEqual(['c']);
  });
});

describe('CreationFlow', () => {
  describe('body sex lock', () => {
    it('accepts a sex that differs from the body: the mirror switches the body', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      h.flow.setBodySex(1, 'male');
      const r = await h.flow.complete(1, 'identity', { ...validIdentity, sex: 'female' });
      expect(r).toEqual({ ok: true });
      expect(h.flow.stateOf(1)?.stepId).toBe('description');
    });

    it('accepts the sex of the body', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      h.flow.setBodySex(1, 'male');
      const r = await h.flow.complete(1, 'identity', validIdentity);
      expect(r).toEqual({ ok: true });
      expect(h.flow.stateOf(1)?.stepId).toBe('description');
    });

    it('accepts the choice and logs a warning when the body is unknown', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      const r = await h.flow.complete(1, 'identity', { ...validIdentity, sex: 'female' });
      expect(r).toEqual({ ok: true });
      expect(h.log).toHaveBeenCalledWith(expect.stringContaining('body sex'));
    });

    it('setBodySex shows the identity step again with the body sex', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      const before = h.shown.length;
      expect(h.shown.at(-1)?.payload.bodySex).toBeUndefined();
      h.flow.setBodySex(1, 'female');
      expect(h.shown.length).toBe(before + 1);
      expect(h.shown.at(-1)?.step).toBe('identity');
      expect(h.shown.at(-1)?.payload.bodySex).toBe('female');
    });

    it('setBodySex with the same value shows the step only once', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      const before = h.shown.length;
      h.flow.setBodySex(1, 'male');
      h.flow.setBodySex(1, 'male');
      expect(h.shown.length).toBe(before + 1);
      h.flow.setBodySex(1, 'female');
      expect(h.shown.length).toBe(before + 2);
    });

    it('setBodySex does not re-show another step', async () => {
      const h = makeHarness();
      await h.flow.begin(1, 7);
      await h.flow.complete(1, 'identity', validIdentity);
      const before = h.shown.length;
      h.flow.setBodySex(1, 'male');
      expect(h.shown.length).toBe(before);
    });
  });

  it('steps run in order and back returns to the previous step', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    expect(h.flow.stateOf(1)?.stepId).toBe('identity');
    expect(h.shown.at(-1)?.step).toBe('identity');

    await h.flow.complete(1, 'identity', validIdentity);
    expect(h.flow.stateOf(1)?.stepId).toBe('description');
    expect(h.shown.at(-1)?.step).toBe('description');

    await h.flow.back(1);
    expect(h.flow.stateOf(1)?.stepId).toBe('identity');
    // the completed identity is offered again as the draft
    expect(h.shown.at(-1)?.payload.draft).toEqual(validIdentity);
  });

  it('keeps the later step draft after back, reconnect, and continue', async () => {
    const start = vi.fn();
    const extra = makeExtraStep(undefined, { start });
    const h = makeHarness({ extraSteps: [extra] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    h.flow.updateDraft(1, 'extra', { n: 9 });
    await h.flow.back(1);
    expect(h.drafts.get(7)?.parked).toEqual({ extra: { n: 9 } });
    await h.flow.begin(2, 7);
    await h.flow.complete(2, 'identity', validIdentity);
    expect(start).toHaveBeenLastCalledWith(expect.objectContaining({ playerId: 2 }), { n: 9 });
  });

  it('resume restores completed data and the current step draft', async () => {
    const h = makeHarness();
    h.drafts.set(7, {
      step: 'description',
      completed: { identity: validIdentity },
      current: { description: 'half written' },
    });
    await h.flow.begin(1, 7);
    expect(h.flow.stateOf(1)?.stepId).toBe('description');
    expect(h.flow.stateOf(1)?.completed.identity).toEqual(validIdentity);
    expect(h.shown.at(-1)?.payload.draft).toEqual({ description: 'half written' });
    expect(h.restored).toEqual([1]);
  });

  it('does not resume when asked not to, and deletes the draft', async () => {
    const h = makeHarness();
    h.drafts.set(7, { step: 'description', completed: { identity: validIdentity } });
    await h.flow.begin(1, 7, { resume: false });
    expect(h.flow.stateOf(1)?.stepId).toBe('identity');
    expect(h.drafts.has(7)).toBe(false);
    expect(h.restored).toEqual([]);
  });

  it('a draft that fails its draftSchema is ignored for that step only', async () => {
    const h = makeHarness();
    h.drafts.set(7, {
      step: 'description',
      completed: { identity: validIdentity },
      current: { description: 42 },
    });
    await h.flow.begin(1, 7);
    expect(h.flow.stateOf(1)?.stepId).toBe('description');
    expect(h.flow.stateOf(1)?.completed.identity).toEqual(validIdentity);
    expect(h.shown.at(-1)?.payload.draft).toBeUndefined();
  });

  it('falls back to the first incomplete step when completed data is invalid', async () => {
    const h = makeHarness();
    h.drafts.set(7, {
      step: 'description',
      completed: { identity: { ...validIdentity, birthdate: '2077-01-01' } },
    });
    await h.flow.begin(1, 7);
    expect(h.flow.stateOf(1)?.stepId).toBe('identity');
    expect(h.flow.stateOf(1)?.completed.identity).toBeUndefined();
  });

  it('invalid data sends creation.invalid with flattened field errors', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', { ...validIdentity, firstname: 'J' });
    expect(h.errors).toHaveLength(1);
    expect(h.errors[0]?.key).toBe('creation.invalid');
    expect(Object.keys(h.errors[0]?.fields ?? {})).toEqual(['firstname']);
    expect(h.flow.stateOf(1)?.stepId).toBe('identity');
  });

  it('complete reports the outcome to the caller', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    expect(
      await h.flow.complete(1, 'identity', { ...validIdentity, firstname: 'J' }),
    ).toEqual({ ok: false, errors: { firstname: expect.any(String) } });
    expect(await h.flow.complete(1, 'nope', {})).toEqual({
      ok: false,
      errors: {},
    });
    expect(await h.flow.complete(1, 'identity', validIdentity)).toEqual({
      ok: true,
    });
  });

  it('the draft is written on step change and on disconnect', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    expect(h.drafts.get(7)?.step).toBe('description');
    expect(h.drafts.get(7)?.completed.identity).toEqual(validIdentity);

    h.flow.updateDraft(1, 'description', { description: 'abc' });
    await h.flow.onDisconnect(1);
    expect(h.drafts.get(7)?.current).toEqual({ description: 'abc' });
    expect(h.flow.stateOf(1)).toBeUndefined();
  });

  it('draft autosave writes only when content changed', async () => {
    const h = makeHarness();
    let tick: () => void = () => {};
    const auto = new DraftAutosave(h.flow, 15, (fn, ms) => {
      expect(ms).toBe(15000);
      tick = fn;
      return 1;
    }, () => {});
    auto.start();
    await h.flow.begin(1, 7);

    await auto.tick();
    expect(h.upserts).toHaveLength(0); // nothing new since begin

    h.flow.updateDraft(1, 'identity', { firstname: 'Jo' });
    await auto.tick();
    expect(h.upserts).toHaveLength(1);
    await auto.tick();
    expect(h.upserts).toHaveLength(1); // unchanged

    h.flow.updateDraft(1, 'identity', { firstname: 'Joe' });
    tick();
    await vi.waitFor(() => expect(h.upserts).toHaveLength(2));
    expect(h.drafts.get(7)?.current).toEqual({ firstname: 'Joe' });
  });

  it('uses the step snapshot for the draft when provided', async () => {
    const extra = makeExtraStep(undefined, { snapshot: () => ({ n: 9 }) });
    const h = makeHarness({ extraSteps: [extra] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.flushAll();
    expect(h.drafts.get(7)?.step).toBe('extra');
    expect(h.drafts.get(7)?.current).toEqual({ n: 9 });
  });

  it('finish writes the character and deletes the draft, then hands over', async () => {
    const persist = vi.fn(async () => {});
    const h = makeHarness({ extraSteps: [makeExtraStep(persist)] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.complete(1, 'extra', { n: 1 });
    await h.flow.complete(1, 'description', { description: 'hi' });

    expect(h.characters).toEqual([{ accountId: 7, description: 'hi' }]);
    expect(persist).toHaveBeenCalledWith(101, { n: 1 }, expect.anything());
    expect(h.drafts.has(7)).toBe(false);
    expect(h.onFinished).toHaveBeenCalledWith(1, 101);
    expect(h.flow.stateOf(1)).toBeUndefined();
  });

  it('finish is atomic and keeps the draft when a persist fails', async () => {
    const persist = vi.fn(async () => {
      throw new Error('boom');
    });
    const h = makeHarness({ extraSteps: [makeExtraStep(persist)] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.complete(1, 'extra', { n: 1 });
    await h.flow.complete(1, 'description', { description: '' });

    expect(h.characters).toHaveLength(0);
    expect(h.drafts.has(7)).toBe(true);
    expect(h.errors.at(-1)?.key).toBe('creation.failed');
    expect(h.onFinished).not.toHaveBeenCalled();
    expect(h.flow.stateOf(1)).toBeDefined();
    expect(h.log).toHaveBeenCalled();
  });

  describe('first spawn point', () => {
    const run = async (h: ReturnType<typeof makeHarness>) => {
      await h.flow.begin(1, 7);
      await h.flow.complete(1, 'identity', validIdentity);
      await h.flow.complete(1, 'extra', { n: 1 });
      await h.flow.complete(1, 'extra2', { n: 2 });
      await h.flow.complete(1, 'description', { description: '' });
    };
    const second = (over: Partial<CreationStepDef> = {}) =>
      makeExtraStep(undefined, { id: 'extra2', order: 60, ...over });

    it('uses defaultSpawn when no step gives one', async () => {
      const h = makeHarness({ extraSteps: [makeExtraStep(), second()] });
      await run(h);
      expect(h.spawns).toEqual([{ x: 1, y: 2, z: 3, yaw: 4 }]);
    });

    it('uses the spawn a step returns, called with its data', async () => {
      const spawn = vi.fn(async () => ({ x: 9, y: 8, z: 7, yaw: 6 }));
      const h = makeHarness({
        extraSteps: [makeExtraStep(undefined, { spawn }), second()],
      });
      await run(h);
      expect(spawn).toHaveBeenCalledWith({ n: 1 });
      expect(h.spawns).toEqual([{ x: 9, y: 8, z: 7, yaw: 6 }]);
    });

    it('the first step in order that returns a value wins, undefined is skipped', async () => {
      const h = makeHarness({
        extraSteps: [
          makeExtraStep(undefined, { spawn: () => undefined }),
          second({ spawn: () => ({ x: 5, y: 5, z: 5, yaw: 5 }) }),
          makeExtraStep(undefined, { id: 'extra3', order: 70, spawn: () => ({ x: 0, y: 0, z: 0, yaw: 0 }) }),
        ],
      });
      await h.flow.begin(1, 7);
      await h.flow.complete(1, 'identity', validIdentity);
      await h.flow.complete(1, 'extra', { n: 1 });
      await h.flow.complete(1, 'extra2', { n: 2 });
      await h.flow.complete(1, 'extra3', { n: 3 });
      await h.flow.complete(1, 'description', { description: '' });
      expect(h.spawns).toEqual([{ x: 5, y: 5, z: 5, yaw: 5 }]);
    });

    it.each([
      ['an empty object', {}],
      ['a NaN coordinate', { x: NaN, y: 1, z: 1, yaw: 1 }],
      ['a missing yaw', { x: 1, y: 1, z: 1 }],
      ['an infinite coordinate', { x: Infinity, y: 1, z: 1, yaw: 1 }],
      ['a string coordinate', { x: '1', y: 1, z: 1, yaw: 1 }],
    ])('skips %s and uses defaultSpawn, with a warning naming the step', async (_n, bad) => {
      const h = makeHarness({
        extraSteps: [
          makeExtraStep(undefined, { spawn: () => bad as never }),
          second(),
        ],
      });
      await run(h);
      expect(h.spawns).toEqual([{ x: 1, y: 2, z: 3, yaw: 4 }]);
      expect(h.onFinished).toHaveBeenCalled();
      expect(h.log).toHaveBeenCalledWith(expect.stringContaining('extra'));
    });

    it('skips an invalid spawn and uses the next step valid one', async () => {
      const h = makeHarness({
        extraSteps: [
          makeExtraStep(undefined, { spawn: () => ({ x: NaN, y: 1, z: 1, yaw: 1 }) }),
          second({ spawn: () => ({ x: 5, y: 6, z: 7, yaw: 8 }) }),
        ],
      });
      await run(h);
      expect(h.spawns).toEqual([{ x: 5, y: 6, z: 7, yaw: 8 }]);
    });

    it('a spawn that throws fails the creation like a persist error', async () => {
      const h = makeHarness({
        extraSteps: [
          makeExtraStep(undefined, {
            spawn: () => {
              throw new Error('boom');
            },
          }),
          second(),
        ],
      });
      await run(h);
      expect(h.characters).toHaveLength(0);
      expect(h.drafts.has(7)).toBe(true);
      expect(h.errors.at(-1)?.key).toBe('creation.failed');
      expect(h.onFinished).not.toHaveBeenCalled();
    });
  });

  it('finish refuses when maxCharacters is reached', async () => {
    const h = makeHarness({ maxCharacters: 1, existingCharacters: 1 });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.complete(1, 'description', { description: '' });
    expect(h.characters).toHaveLength(0);
    expect(h.errors.at(-1)?.key).toBe('creation.failed');
    expect(h.onFinished).not.toHaveBeenCalled();
  });

  it('calls stop on a step when it is left', async () => {
    const stop = vi.fn();
    const h = makeHarness({ extraSteps: [makeExtraStep(undefined, { stop })] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    expect(stop).not.toHaveBeenCalled();
    await h.flow.complete(1, 'extra', { n: 1 }); // leaving the step
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('cancel writes the draft, stops the step and drops the state', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    h.flow.updateDraft(1, 'description', { description: 'wip' });
    await h.flow.cancel(1);
    expect(h.drafts.get(7)?.current).toEqual({ description: 'wip' });
    expect(h.flow.stateOf(1)).toBeUndefined();
  });

  it('flushAll and onDisconnect never throw when the write fails', async () => {
    const h = makeHarness();
    await h.flow.begin(1, 7);
    h.flow.updateDraft(1, 'identity', { firstname: 'Jo' });
    h.fail.upsert = true;
    await expect(h.flow.flushAll()).resolves.toBeUndefined();
    await expect(h.flow.onDisconnect(1)).resolves.toBeUndefined();
    expect(h.log).toHaveBeenCalled();
    expect(h.flow.stateOf(1)).toBeUndefined();
  });

  it('inputs for an unknown player are refused quietly', async () => {
    const h = makeHarness();
    await expect(h.flow.complete(9, 'identity', validIdentity)).resolves.toEqual({
      ok: false,
      errors: {},
    });
    await expect(h.flow.back(9)).resolves.toBeUndefined();
    await expect(h.flow.finish(9)).resolves.toBeUndefined();
    expect(() => h.flow.updateDraft(9, 'identity', {})).not.toThrow();
    await expect(h.flow.onDisconnect(9)).resolves.toBeUndefined();
    await expect(h.flow.cancel(9)).resolves.toBeUndefined();
    expect(h.errors).toHaveLength(0);
  });
});

describe('identity step', () => {
  it('identity rejects a 1-letter name and a 2077 birthdate', () => {
    expect(identitySchema.safeParse(validIdentity).success).toBe(true);
    expect(identitySchema.safeParse({ ...validIdentity, firstname: 'J' }).success).toBe(false);
    expect(identitySchema.safeParse({ ...validIdentity, birthdate: '2077-01-01' }).success).toBe(false);
    expect(identitySchema.safeParse({ ...validIdentity, birthdate: '1989-12-31' }).success).toBe(false);
    expect(identitySchema.safeParse({ ...validIdentity, birthdate: '2001-02-30' }).success).toBe(false);
    expect(identitySchema.safeParse({ ...validIdentity, sex: 'other' }).success).toBe(false);
  });

  it('trims names and accepts accents, apostrophes and hyphens', () => {
    const r = identitySchema.parse({ ...validIdentity, firstname: '  Jean-Éloi ', lastname: "D'Arc" });
    expect(r.firstname).toBe('Jean-Éloi');
    expect(r.lastname).toBe("D'Arc");
  });
});

describe('startDraftPurge', () => {
  it('purges at startup then every 24 h, and can be stopped', async () => {
    const purge = vi.fn(async () => 0);
    let tick: () => void = () => {};
    const cleared = vi.fn();
    const stop = startDraftPurge({} as never, 30, {
      purge,
      setIntervalFn: (fn, ms) => {
        expect(ms).toBe(86_400_000);
        tick = fn;
        return 'timer';
      },
      clearIntervalFn: cleared,
    });
    expect(purge).toHaveBeenCalledTimes(1);
    expect(purge).toHaveBeenCalledWith({}, 30);
    tick();
    expect(purge).toHaveBeenCalledTimes(2);
    stop();
    expect(cleared).toHaveBeenCalledWith('timer');
  });
});

describe('CreationFlow and third-party steps', () => {
  const tabs = [
    { id: 'identity', title: 'creation.identity' },
    { id: 'extra', title: 'extra.title' },
    { id: 'description', title: 'creation.description' },
  ];

  it('tells the core page when a third-party step starts', async () => {
    const h = makeHarness({ extraSteps: [makeExtraStep()] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    expect(h.shown.at(-1)).toEqual({
      id: 1,
      step: 'extra',
      payload: { step: 'extra', tabs },
    });
  });

  it('a back gives the step a plain draft, never the object kept in completed', async () => {
    const seen: unknown[][] = [];
    const h = makeHarness({ extraSteps: [makeExtraStep(undefined, { start: (...args) => void seen.push(args) })] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.complete(1, 'extra', { n: 1 });
    await h.flow.back(1);
    const [session, draft] = seen.at(-1) as [{ completed: Record<string, unknown> }, unknown];
    expect(draft).toEqual({ n: 1 });
    expect(draft).not.toBe(session.completed['extra']);
    expect(() => JSON.stringify({ completed: session.completed, draft })).not.toThrow();
  });

  it('tells the core page on a resume and on a back to a third-party step', async () => {
    const h = makeHarness({ extraSteps: [makeExtraStep()] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    await h.flow.complete(1, 'extra', { n: 1 });
    await h.flow.back(1);
    expect(h.shown.at(-1)?.step).toBe('extra');
    await h.flow.cancel(1);
    await h.flow.begin(1, 7);
    expect(h.shown.at(-1)?.step).toBe('extra');
  });

  it('shows a core step once, through the step itself', async () => {
    const h = makeHarness({ extraSteps: [makeExtraStep()] });
    await h.flow.begin(1, 7);
    expect(h.shown.filter((s) => s.step === 'identity')).toHaveLength(1);
  });
});

describe('CreationFlow and bridged schemas', () => {
  // what a schema looks like after crossing resources: a plain safeParse, possibly async
  const bridged = (real: z.ZodType) => ({
    safeParse: async (data: unknown) => {
      const r = real.safeParse(data);
      return r.success
        ? { success: true, data: r.data }
        : { success: false, error: { issues: r.error.issues } };
    },
  });
  const shape = z.object({ n: z.number() });
  const asyncStep = (over: Partial<CreationStepDef> = {}) =>
    makeExtraStep(undefined, {
      schema: bridged(shape) as never,
      draftSchema: bridged(shape.partial()) as never,
      ...over,
    });

  it('completes, with field errors, through an async safeParse', async () => {
    const h = makeHarness({ extraSteps: [asyncStep()] });
    await h.flow.begin(1, 7);
    await h.flow.complete(1, 'identity', validIdentity);
    const bad = await h.flow.complete(1, 'extra', { n: 'x' });
    expect(bad.ok).toBe(false);
    expect(Object.keys((bad as { errors: object }).errors)).toEqual(['n']);
    expect(await h.flow.complete(1, 'extra', { n: 1 })).toEqual({ ok: true });
    expect(h.flow.stateOf(1)?.completed.extra).toEqual({ n: 1 });
  });

  it('resumes completed data and the draft through an async safeParse', async () => {
    const start = vi.fn();
    const h = makeHarness({ extraSteps: [asyncStep({ start })] });
    h.drafts.set(7, {
      step: 'extra',
      completed: { identity: validIdentity },
      current: { n: 5 },
    });
    await h.flow.begin(1, 7);
    expect(h.flow.stateOf(1)?.completed.identity).toEqual(validIdentity);
    expect(h.flow.stateOf(1)?.stepId).toBe('extra');
    expect(start).toHaveBeenLastCalledWith(expect.anything(), { n: 5 });
    h.drafts.set(7, { step: 'extra', completed: { identity: validIdentity }, current: { n: 'x' } });
    await h.flow.begin(1, 7);
    expect(start).toHaveBeenLastCalledWith(expect.anything(), undefined);
  });

  it('a safeParse that throws or rejects fails the step without escaping', async () => {
    for (const boom of [
      () => {
        throw new Error('bridge down');
      },
      () => Promise.reject(new Error('bridge down')),
    ]) {
      const h = makeHarness({ extraSteps: [asyncStep({ schema: { safeParse: boom } as never })] });
      await h.flow.begin(1, 7);
      await h.flow.complete(1, 'identity', validIdentity);
      const r = await h.flow.complete(1, 'extra', { n: 1 });
      expect(r).toEqual({ ok: false, errors: {} });
      expect(h.errors.at(-1)?.key).toBe('creation.failed');
      expect(h.log).toHaveBeenCalled();
      expect(h.flow.stateOf(1)?.stepId).toBe('extra');
    }
  });
});

it('starter kit is seeded in the creation transaction after step persistence', async () => {
  let creationTx: unknown;
  const persist = vi.fn<NonNullable<CreationStepDef['persist']>>(async (_id, _data, tx) => { creationTx = tx; });
  const seed = vi.fn<import('@cyberrp/sdk/types').CyberRPServerApi['inventory']['seed']>(async (_id, _item, _n, _opts, tx) => {
    expect(tx).toBe(creationTx);
    return _item === 'bad' ? { ok: false as const, reason: 'weight' } : { ok: true as const };
  });
  const kit = [
    { item: 'bad', quantity: 1 },
    { item: 'Items.Cap', quantity: 1, worn: true, quality: 'Rare', parts: [], metadata: { starter: true } },
  ];
  const h = makeHarness({ extraSteps: [makeExtraStep(persist)], starterKit: kit, inventory: { seed } });
  await h.flow.begin(1, 7);
  await h.flow.complete(1, 'identity', validIdentity);
  await h.flow.complete(1, 'extra', { n: 1 });
  await h.flow.complete(1, 'description', { description: '' });
  expect(creationTx).not.toBe(h.db);
  expect(seed.mock.calls).toEqual([
    [101, 'bad', 1, {}, creationTx],
    [101, 'Items.Cap', 1, { worn: true, quality: 'Rare', parts: [], metadata: { starter: true } }, creationTx],
  ]);
  expect(h.log).toHaveBeenCalledWith(expect.stringContaining('bad refused: weight'));
  expect(h.onFinished).toHaveBeenCalledWith(1, 101);
});

it('opens the personal bank account in the creation transaction, adopted after commit', async () => {
  let creationTx: unknown;
  const persist = vi.fn<NonNullable<CreationStepDef['persist']>>(async (_id, _data, tx) => { creationTx = tx; });
  const account = { id: 5, number: 'MB-0000-0005', kind: 'personal' as const, label: null, balance: 0, holders: [101], closed: false };
  const adopt = vi.fn();
  const openPersonalTx = vi.fn(async (tx: unknown, _characterId: number) => {
    expect(tx).toBe(creationTx);
    expect(adopt).not.toHaveBeenCalled();
    return account;
  });
  const h = makeHarness({ extraSteps: [makeExtraStep(persist)], money: { openPersonalTx, adopt } });
  await h.flow.begin(1, 7);
  await h.flow.complete(1, 'identity', validIdentity);
  await h.flow.complete(1, 'extra', { n: 1 });
  await h.flow.complete(1, 'description', { description: '' });
  expect(openPersonalTx).toHaveBeenCalledWith(creationTx, 101);
  expect(adopt).toHaveBeenCalledExactlyOnceWith(account);
});

it('a failed bank account opening aborts the creation and adopts nothing', async () => {
  const adopt = vi.fn();
  const openPersonalTx = vi.fn(async () => { throw new Error('db down'); });
  const h = makeHarness({ money: { openPersonalTx, adopt } });
  await h.flow.begin(1, 7);
  await h.flow.complete(1, 'identity', validIdentity);
  await h.flow.complete(1, 'description', { description: '' });
  expect(adopt).not.toHaveBeenCalled();
  expect(h.characters).toEqual([]);
  expect(h.errors).toContainEqual(expect.objectContaining({ key: 'creation.failed' }));
});
