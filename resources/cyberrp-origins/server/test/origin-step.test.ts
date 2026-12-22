import type { CreationSession } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { loadOriginConfig } from '../src/config';
import { createOriginStep, OriginSessions } from '../src/origin-step';
import { createOriginHandlers } from '../src/rpc/handlers';
import { makeFakeDb } from './fake-db';

const config = loadOriginConfig({
  origins: [
    {
      id: 'arasaka',
      name: { fr: 'Arasaka', en: 'Arasaka' },
      description: { fr: 'FR a', en: 'EN a' },
    },
    {
      id: 'mox',
      name: { fr: 'Les Mox', en: 'Mox' },
      description: { fr: 'FR m', en: 'EN m' },
      logo: 'mox.png',
    },
  ],
});

function setup() {
  const view = { show: vi.fn(), hide: vi.fn() };
  const sessions = new OriginSessions();
  const step = createOriginStep({ config, view, sessions });
  const session = (locale: 'fr' | 'en' = 'fr'): CreationSession => ({
    playerId: 7,
    stepId: 'origin',
    locale,
    completed: {},
    complete: vi.fn(),
    back: vi.fn(),
    updateDraft: vi.fn(),
  });
  return { view, sessions, step, session, handlers: createOriginHandlers({ config, sessions }) };
}

describe('origin step', () => {
  it('has the id, order and title of the brief', () => {
    const { step } = setup();
    expect([step.id, step.order, step.title]).toEqual(['origin', 20, 'origins.step_title']);
  });

  it('schema accepts a configured id and rejects an unknown or malformed one', () => {
    const { step } = setup();
    expect(step.schema.safeParse({ originId: 'mox' }).success).toBe(true);
    expect(step.schema.safeParse({ originId: 'nope' }).success).toBe(false);
    expect(step.schema.safeParse({}).success).toBe(false);
    expect(step.schema.safeParse({ originId: 'mox', extra: 1 }).success).toBe(false);
  });

  it('start shows the origins translated to the session locale, with the draft', () => {
    const { step, view, session } = setup();
    step.start(session('fr'), { originId: 'mox' });
    expect(view.show).toHaveBeenCalledWith(7, {
      locale: 'fr',
      origins: [
        { id: 'arasaka', name: 'Arasaka', description: 'FR a' },
        { id: 'mox', name: 'Les Mox', description: 'FR m', logo: 'mox.png' },
      ],
      draft: { originId: 'mox' },
    });
  });

  it('start in english, without a draft', () => {
    const { step, view, session } = setup();
    step.start(session('en'));
    const payload = view.show.mock.calls[0]?.[1];
    expect(payload.origins[1].name).toBe('Mox');
    expect(payload.draft).toBeUndefined();
    expect(payload.locale).toBe('en');
  });

  it('stop hides the view and forgets the session', async () => {
    const { step, view, session, handlers } = setup();
    const s = session();
    step.start(s);
    step.stop?.(s);
    expect(view.hide).toHaveBeenCalledWith(7);
    expect(await handlers.complete(7, { originId: 'mox' })).toEqual({
      ok: false,
      reason: 'origins.no_session',
    });
  });

  it('persist inserts the origin row', async () => {
    const { step } = setup();
    const db = makeFakeDb();
    await step.persist?.(5, { originId: 'mox' }, db);
    expect(db.rows.get(5)).toBe('mox');
  });

  it('shows and persists the configured starter kit and returns the configured spawn', async () => {
    const origin = config.origins[0]!;
    const name = { fr: 'Point test', en: 'Test point' };
    const spawn = { x: 10, y: 20, z: 30, yaw: 40 };
    const configured = loadOriginConfig({
      origins: [{
        ...origin,
        spawn: { ...spawn, name },
        starter: { money: 500, items: [{ record: 'Items.example', name, quantity: 2 }] },
      }],
    });
    const { view, session } = setup();
    const step = createOriginStep({ config: configured, view });
    step.start(session('fr'));
    expect(view.show.mock.lastCall?.[1].origins[0]).toMatchObject({
      spawn: 'Point test',
      money: 500,
      items: [{ name: 'Point test', quantity: 2 }],
    });
    expect(step.spawn?.({ originId: origin.id })).toEqual(spawn);

    const db = makeFakeDb();
    const execute = vi.fn(async () => ({ affectedRows: 1, insertId: 0 }));
    await step.persist?.(5, { originId: origin.id }, { ...db, execute });
    expect(execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO character_origin_starters'),
      [5, 500, JSON.stringify([{ record: 'Items.example', quantity: 2 }]), '[]'],
    );
  });
});

describe('origin rpc handlers', () => {
  it('complete validates then completes the creation session', async () => {
    const { step, session, handlers } = setup();
    const s = session();
    step.start(s);
    expect(await handlers.complete(7, { originId: 'mox' })).toEqual({ ok: true });
    expect(s.complete).toHaveBeenCalledWith({ originId: 'mox' });
  });

  it('complete refuses an unknown id without completing', async () => {
    const { step, session, handlers } = setup();
    const s = session();
    step.start(s);
    expect(await handlers.complete(7, { originId: 'nope' })).toEqual({
      ok: false,
      reason: 'origins.unknown_origin',
    });
    expect(s.complete).not.toHaveBeenCalled();
  });

  it('complete refuses a player without a session', async () => {
    const { handlers } = setup();
    expect(await handlers.complete(99, { originId: 'mox' })).toEqual({
      ok: false,
      reason: 'origins.no_session',
    });
  });

  it('back and updateDraft relay to the session', () => {
    const { step, session, handlers } = setup();
    const s = session();
    step.start(s);
    handlers.updateDraft(7, { originId: 'arasaka' });
    handlers.back(7);
    expect(s.updateDraft).toHaveBeenCalledWith({ originId: 'arasaka' });
    expect(s.back).toHaveBeenCalled();
  });

  it('updateDraft ignores a malformed draft; both ignore an unknown player', () => {
    const { step, session, handlers } = setup();
    const s = session();
    step.start(s);
    handlers.updateDraft(7, { originId: 'x'.repeat(100) });
    handlers.updateDraft(99, { originId: 'mox' });
    handlers.back(99);
    expect(s.updateDraft).not.toHaveBeenCalled();
    expect(s.back).not.toHaveBeenCalled();
  });
});
