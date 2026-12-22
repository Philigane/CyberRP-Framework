import { describe, expect, it, vi } from 'vitest';
import { createRpcHandlers } from '../../src/rpc/handlers';
import { defaultVoiceRangeMeters, type VoiceRangeMeters } from '../../../shared/voice-range';
import type { SessionState } from '../../src/session/session-state';

function setup(state?: SessionState, resumed = false, voiceRangeMeters: VoiceRangeMeters = defaultVoiceRangeMeters) {
  const sessions = {
    stateOf: vi.fn((_id: number) => state),
    onClientReady: vi.fn(async () => {}),
    onLoginInput: vi.fn(async () => ({ ok: true as const })),
    onSelectCharacter: vi.fn(async () => ({ ok: true as const })),
    onDeleteCharacter: vi.fn(async () => ({ ok: true as const })),
    onCreateCharacter: vi.fn(async () => ({ ok: true as const })),
    onCancelCreation: vi.fn(async () => ({ ok: true as const })),
    onSetLocale: vi.fn(async () => {}),
    onLogout: vi.fn(async () => ({ ok: true as const })),
  };
  const creation = {
    complete: vi.fn(async () => ({ ok: true as const })),
    back: vi.fn(async () => {}),
    updateDraft: vi.fn(),
    finish: vi.fn(async () => {}),
    setBodySex: vi.fn(),
  };
  const recovery = { tryResume: vi.fn(async () => resumed) };
  const h = createRpcHandlers({
    sessions,
    voiceRangeMeters,
    creation,
    recovery,
    getPlayerInfo: (id) => ({ ip: `ip${id}`, nickname: `n${id}` }),
    log: () => {},
  });
  return { h, sessions, creation, recovery };
}

const creating: SessionState = { kind: 'creating', accountId: 1 };
const selecting: SessionState = { kind: 'selecting', accountId: 1 };

describe('rpc handlers', () => {
  it('returns configured voice distances for every logged-in session', () => {
    const meters = { whisper: 2, normal: 8, shout: 20, yell: 35 };
    const playing: SessionState = { kind: 'playing', accountId: 1, characterId: 10 };
    for (const state of [selecting, creating, playing]) {
      expect(setup(state, false, meters).h.voiceRangeMeters(3)).toEqual(meters);
    }
  });

  it('rejects voice distance requests before login', () => {
    for (const state of [undefined, { kind: 'connecting' } as const, { kind: 'login' } as const]) {
      expect(() => setup(state).h.voiceRangeMeters(3)).toThrow(/requires login/);
    }
  });

  it('hello tries the restart resume first, then falls back to onClientReady', async () => {
    const t = setup();
    await t.h.hello(3, { locale: 'en' });
    expect(t.recovery.tryResume).toHaveBeenCalledWith({ id: 3, ip: 'ip3', nickname: 'n3' });
    expect(t.sessions.onClientReady).toHaveBeenCalledWith(3, { locale: 'en' });

    const r = setup(undefined, true);
    await r.h.hello(3, {});
    expect(r.sessions.onClientReady).not.toHaveBeenCalled();
  });

  it('a client select never passes fromCreation', async () => {
    const t = setup(creating);
    await t.h.selectCharacter(1, 10);
    expect(t.sessions.onSelectCharacter).toHaveBeenCalledWith(1, 10);
  });

  it('create passes resume and cancel goes through the session manager', async () => {
    const t = setup(selecting);
    await t.h.createCharacter(1, { resume: false });
    expect(t.sessions.onCreateCharacter).toHaveBeenCalledWith(1, { resume: false });
    await t.h.cancelCreation(1);
    expect(t.sessions.onCancelCreation).toHaveBeenCalledWith(1);
  });

  it('logout goes through the session manager', async () => {
    const t = setup(selecting);
    expect(await t.h.logout(1)).toEqual({ ok: true });
    expect(t.sessions.onLogout).toHaveBeenCalledWith(1);
  });

  it('creation inputs only reach the flow while creating', async () => {
    const t = setup(selecting);
    expect(await t.h.completeStep(1, { stepId: 'identity', data: {} })).toEqual({
      ok: false,
      errors: {},
    });
    await t.h.back(1);
    await t.h.updateDraft(1, { stepId: 'identity', data: {} });
    await t.h.finish(1);
    await t.h.reportBody(1, { sex: 'male' });
    expect(t.creation.setBodySex).not.toHaveBeenCalled();
    expect(t.creation.complete).not.toHaveBeenCalled();
    expect(t.creation.back).not.toHaveBeenCalled();
    expect(t.creation.updateDraft).not.toHaveBeenCalled();
    expect(t.creation.finish).not.toHaveBeenCalled();

    const c = setup(creating);
    expect(await c.h.completeStep(1, { stepId: 'identity', data: { a: 1 } })).toEqual({ ok: true });
    expect(c.creation.complete).toHaveBeenCalledWith(1, 'identity', { a: 1 });
    await c.h.finish(1);
    expect(c.creation.finish).toHaveBeenCalledWith(1);
    await c.h.reportBody(1, { sex: 'female' });
    expect(c.creation.setBodySex).toHaveBeenCalledWith(1, 'female');
  });

  it('a throwing handler resolves to errors.internal', async () => {
    const t = setup(selecting);
    t.sessions.onLoginInput.mockRejectedValueOnce(new Error('boom'));
    expect(await t.h.authSubmit(1, {})).toEqual({ ok: false, reason: 'errors.internal' });
  });
});
