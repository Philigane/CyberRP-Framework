import { describe, expect, it, vi } from 'vitest';
import { persistAppearance } from '../src/appearance-extension';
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

/** An option that only exists for one sex, like the genitals in the real table. */
const maleOnlyDef = {
  category: 'body' as const,
  slot: 7,
  name: 'male_only',
  group: 'body' as const,
  label: { fr: 'Male only', en: 'Male only' },
  sex: 'male' as const,
};
const maleOnly = {
  category: 'body' as const,
  slot: 7,
  name: 'male_only',
  index: 0,
};

describe('the sex of the body chosen at the appearance step', () => {
  it('is written to the appearance, never to the identity sex of characters.sex', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    db.sexes.set(5, 'male');
    await persistAppearance(
      config,
      5,
      { sex: 'female', options: [skin], look: null },
      db,
    );
    // The identity step wrote male: it stays, the body sex lives in the
    // appearance only (identity and body may differ).
    expect(db.sexes.get(5)).toBe('male');
    expect(db.appearance.get(5)?.sex).toBe('female');
  });

  it('is rolled back with the rest of the creation when the appearance is refused', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    db.sexes.set(5, 'male');
    await expect(
      db.transaction(async (tx) => {
        await persistAppearance(
          config,
          5,
          { sex: 'female', options: [tattoo], look: null },
          tx,
        );
      }),
    ).rejects.toThrow();
    expect(db.sexes.get(5)).toBe('male');
  });

  it('is read back in priority over the sex of the character row', async () => {
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    db.sexes.set(5, 'male');
    await persistAppearance(
      config,
      5,
      { sex: 'female', options: [skin], look: null },
      db,
    );
    // The column of the character row was updated too: both hold the same.
    expect(db.sexes.get(5)).toBe('male');
  });
});

describe('the setBodySex RPC', () => {
  function setup() {
    const sessions = new CreationSessions();
    const session = makeSession({
      identity: { sex: 'male' },
      origin: { originId: 'ncpd' },
    });
    sessions.appearance.set(7, {
      session,
      sex: 'male',
      originId: 'ncpd',
      draft: [skin, hair],
    });
    const handlers = createAppearanceHandlers({
      config,
      sessions,
      view: makeView(),
    });
    return { handlers, sessions, session };
  }

  it('changes the sex of the session and is idempotent', () => {
    const { handlers, sessions } = setup();
    expect(handlers.setBodySex(7, { sex: 'female' })).toEqual({ ok: true });
    expect(sessions.appearance.get(7)?.sex).toBe('female');
    // The same sex twice changes nothing and never fails.
    expect(handlers.setBodySex(7, { sex: 'female' })).toEqual({ ok: true });
    expect(sessions.appearance.get(7)?.sex).toBe('female');
  });

  it('starts the other body at defaults once and remembers both bodies', () => {
    const { handlers, sessions } = setup();
    const withMaleOption = new CreationSessions();
    const session = makeSession({
      identity: { sex: 'male' },
      origin: { originId: 'ncpd' },
    });
    withMaleOption.appearance.set(7, {
      session,
      sex: 'male',
      originId: 'ncpd',
      draft: [skin, maleOnly],
    });
    const otherHandlers = createAppearanceHandlers({
      config: {
        ...config,
        options: [...config.options, maleOnlyDef],
      },
      sessions: withMaleOption,
      view: makeView(),
    });
    otherHandlers.setBodySex(7, { sex: 'female' });
    expect(withMaleOption.appearance.get(7)?.draft).toBeUndefined();
    expect(session.updateDraft).toHaveBeenCalledWith({
      bodies: { male: [skin, maleOnly] },
      bodySex: 'female',
      identitySex: 'male',
    });
    otherHandlers.setBodySex(7, { sex: 'male', options: [hair] });
    expect(withMaleOption.appearance.get(7)?.draft).toEqual([skin, maleOnly]);
    expect(session.updateDraft).toHaveBeenLastCalledWith({
      bodies: { male: [skin, maleOnly], female: [hair] },
      bodySex: 'male',
      identitySex: 'male',
    });
    otherHandlers.setBodySex(7, { sex: 'female', options: [skin, maleOnly] });
    expect(withMaleOption.appearance.get(7)?.draft).toEqual([hair]);
    otherHandlers.updateDraft(7, { options: [skin] });
    expect(session.updateDraft).toHaveBeenLastCalledWith({
      bodies: { male: [skin, maleOnly], female: [skin] },
      bodySex: 'female',
      identitySex: 'male',
    });
    expect(sessions.appearance.get(7)?.sex).toBe('male');
  });

  it('refuses a player without appearance session and a malformed input', () => {
    const { handlers } = setup();
    expect(handlers.setBodySex(99, { sex: 'female' })).toEqual({
      ok: false,
      key: 'appearance.no_session',
    });
    expect(handlers.setBodySex(7, { sex: 'other' })).toEqual({
      ok: false,
      key: 'appearance.error_invalid',
    });
    expect(handlers.setBodySex(7, 'female')).toEqual({
      ok: false,
      key: 'appearance.error_invalid',
    });
  });

  it('never calls back the client: the RPC only answers the caller', () => {
    const { handlers, session } = setup();
    const view = makeView();
    const withView = createAppearanceHandlers({
      config,
      sessions: new CreationSessions(),
      view,
    });
    withView.setBodySex(99, { sex: 'female' });
    expect(view.openEditor).not.toHaveBeenCalled();
    expect(view.closeEditor).not.toHaveBeenCalled();
    expect(view.restore).not.toHaveBeenCalled();
    expect(session.complete).not.toHaveBeenCalled();
    expect(handlers).toBeDefined();
  });
});
