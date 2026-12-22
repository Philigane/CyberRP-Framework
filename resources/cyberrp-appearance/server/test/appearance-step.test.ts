import { describe, expect, it, vi } from 'vitest';
import { createAppearanceStep } from '../src/appearance-step';
import { createAppearanceHandlers } from '../src/rpc/handlers';
import { CreationSessions } from '../src/sessions';
import {
  config,
  hair,
  makeFakeDb,
  makeSession,
  makeView,
  skin,
  tattoo,
} from './fixtures';

function setup() {
  const view = makeView();
  const sessions = new CreationSessions();
  const log = vi.fn();
  const step = createAppearanceStep({ config, view, sessions, log });
  const handlers = createAppearanceHandlers({
    config,
    sessions,
    view,
  });
  return { view, sessions, log, step, handlers };
}

describe('appearance step', () => {
  it('has the id, order and title of the brief', () => {
    const { step } = setup();
    expect([step.id, step.order, step.title]).toEqual([
      'appearance',
      30,
      'appearance.step_title',
    ]);
  });

  it('start without a draft opens the editor with the allowed options and the defaults', () => {
    const { step, view } = setup();
    step.start(makeSession());
    const [id, payload] = view.openEditor.mock.calls[0]!;
    expect(id).toBe(7);
    // ncpd may not have the tyger_claws tattoo
    expect(payload.options.map((o: { name: string }) => o.name)).toEqual([
      'skin_color',
      'hairstyle',
    ]);
    expect(payload.start).toEqual([
      { category: 'head', slot: 1, name: 'skin_color', index: 2 },
      { category: 'head', slot: 39, name: 'hairstyle', index: 0 },
    ]);
    expect(payload.draft).toBeUndefined();
    expect(payload.locale).toBe('fr');
  });

  it('start reads the sex from the identity step', () => {
    const { step, view } = setup();
    step.start(
      makeSession({
        identity: { sex: 'female' },
        origin: { originId: 'ncpd' },
      }),
    );
    expect(view.openEditor.mock.calls[0]![1].start).toEqual([
      { category: 'head', slot: 1, name: 'skin_color', index: 3 },
    ]);
  });

  it('start sends a valid draft along, and drops what the origin may not have', () => {
    const { step, view } = setup();
    step.start(makeSession(), { options: [hair, tattoo] });
    expect(view.openEditor.mock.calls[0]![1].draft).toEqual([hair]);
  });

  it('restores the selected body and its own draft after reopening the step', () => {
    const { step, view, handlers } = setup();
    step.start(makeSession(), {
      identitySex: 'male',
      bodySex: 'female',
      bodies: { male: [hair], female: [skin] },
    });
    expect(view.openEditor.mock.lastCall?.[1]).toMatchObject({
      sex: 'female',
      draft: [skin],
    });
    handlers.setBodySex(7, { sex: 'male', options: [skin] });
    expect(view.openEditor.mock.lastCall?.[1]).toMatchObject({
      sex: 'male',
      draft: [hair],
    });
  });

  it('start after a step back shows the completed data without forbidden options', () => {
    const { step, view } = setup();
    const completed = {
      identity: { sex: 'male' },
      origin: { originId: 'ncpd' },
      appearance: {
        options: [skin, tattoo],
        look: null,
        sex: 'male',
        originId: 'tyger_claws',
      },
    };
    step.start(makeSession(completed), completed.appearance);
    const payload = view.openEditor.mock.calls[0]![1];
    expect(payload.start).toEqual([skin]);
    expect(payload.draft).toBeUndefined();
    expect(payload.locale).toBe('fr');
  });

  it('start without a origin logs and goes back', () => {
    const { step, view, log } = setup();
    const session = makeSession({ identity: { sex: 'male' } });
    step.start(session);
    expect(session.back).toHaveBeenCalled();
    expect(view.openEditor).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(expect.stringContaining('origin'));
  });

  it('schema takes the data the handler completes with and nothing else', () => {
    const { step } = setup();
    const data = {
      options: [skin],
      look: null,
      sex: 'male',
      originId: 'ncpd',
    };
    expect(step.schema.safeParse(data).success).toBe(true);
    expect(step.schema.safeParse({ ...data, extra: 1 }).success).toBe(false);
    expect(step.schema.safeParse({ ...data, sex: 'x' }).success).toBe(false);
    expect(
      step.schema.safeParse({
        ...data,
        options: [{ ...skin, slot: undefined }],
      }).success,
    ).toBe(false);
  });

  it('snapshot returns the last draft', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    expect(step.snapshot?.(session)).toBeUndefined();
    handlers.updateDraft(7, { options: [skin] });
    expect(step.snapshot?.(session)).toEqual({ options: [skin] });
    expect(session.updateDraft).toHaveBeenCalledWith({ options: [skin] });
  });

  it('stop closes the editor and forgets the session', () => {
    const { step, view, handlers } = setup();
    const session = makeSession();
    step.start(session);
    step.stop?.(session);
    expect(view.closeEditor).toHaveBeenCalledWith(7);
    expect(
      handlers.submitAppearance(7, { options: [skin], look: null }),
    ).toEqual({
      ok: false,
      key: 'appearance.no_session',
    });
  });

  it('persist writes the appearance row', async () => {
    const { step } = setup();
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    await step.persist?.(
      5,
      { options: [skin], look: ['a'], sex: 'male', originId: 'ncpd' },
      db,
    );
    expect(db.appearance.get(5)).toEqual({
      sex: 'male',
      options: JSON.stringify([skin]),
      look: '["a"]',
    });
  });

  it('the sex chosen by the player is kept for the options and the character', () => {
    const { step, handlers, sessions } = setup();
    step.start(makeSession());
    expect(sessions.appearance.get(7)?.sex).toBe('male');
    expect(handlers.setBodySex(7, { sex: 'female' })).toEqual({ ok: true });
    expect(sessions.appearance.get(7)?.sex).toBe('female');
  });

  it('the sex handler refuses an unknown sex and a player without session', () => {
    const { handlers } = setup();
    expect(handlers.setBodySex(7, { sex: 'other' })).toEqual({
      ok: false,
      key: 'appearance.error_invalid',
    });
    expect(handlers.setBodySex(7, { sex: 'female' })).toEqual({
      ok: false,
      key: 'appearance.no_session',
    });
  });
});

describe('appearance rpc handlers', () => {
  it('submitAppearance valid answers ok then completes the session', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    expect(
      handlers.submitAppearance(7, { options: [skin, hair], look: ['x'] }),
    ).toEqual({
      ok: true,
    });
    expect(session.complete).toHaveBeenCalledWith({
      options: [skin, hair],
      look: ['x'],
      sex: 'male',
      originId: 'ncpd',
    });
  });

  it('submitAppearance refused returns the key and does not complete', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    expect(
      handlers.submitAppearance(7, { options: [tattoo], look: null }),
    ).toEqual({
      ok: false,
      key: 'appearance.error_forbidden',
    });
    expect(
      handlers.submitAppearance(7, {
        options: [{ ...skin, name: 'nope' }],
        look: null,
      }),
    ).toEqual({
      ok: false,
      key: 'appearance.error_unknown_option',
    });
    expect(session.complete).not.toHaveBeenCalled();
  });

  it('submitAppearance refuses the same option twice and malformed input', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    expect(
      handlers.submitAppearance(7, { options: [skin, skin], look: null }),
    ).toEqual({
      ok: false,
      key: 'appearance.error_duplicate_option',
    });
    expect(handlers.submitAppearance(7, { options: 'x' })).toEqual({
      ok: false,
      key: 'appearance.error_invalid',
    });
    expect(session.complete).not.toHaveBeenCalled();
  });

  it('submitAppearance without a session is refused', () => {
    const { handlers } = setup();
    expect(handlers.submitAppearance(99, { options: [], look: null })).toEqual({
      ok: false,
      key: 'appearance.no_session',
    });
  });

  it('back and updateDraft ignore a player without a session or a bad draft', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    handlers.updateDraft(7, { options: 'x' });
    handlers.updateDraft(99, { options: [skin] });
    handlers.back(99);
    expect(session.updateDraft).not.toHaveBeenCalled();
    expect(session.back).not.toHaveBeenCalled();
    handlers.back(7);
    expect(session.back).toHaveBeenCalled();
  });
});
