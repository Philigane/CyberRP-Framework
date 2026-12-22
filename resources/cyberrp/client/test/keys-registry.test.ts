import { describe, expect, it, vi } from 'vitest';
import { createKeyRegistry } from '../src/keys/registry';
import { createKeyStorage } from '../src/keys/storage';

function setup(bindings = {}, defaults = {}) {
  const log = vi.fn();
  const registry = createKeyRegistry({
    prefs: createKeyStorage({
      get: () => JSON.stringify({ version: 1, bindings, emotes: [] }),
      set: vi.fn(),
      save: vi.fn(),
    }),
    configDefaults: () => defaults,
    log,
  });
  const a = {
    id: 'test:a',
    label: 'A',
    category: 'general',
    defaultKey: 'IK_F',
    onPress: vi.fn(),
    onRelease: vi.fn(),
  };
  registry.register('test', a);
  return { registry, a, log };
}
const allow = { allowed: () => true };
describe('key registry', () => {
  it('resolves player, config, declared defaults and explicit unbound', () => {
    expect(setup().registry.keyOf('test:a')).toBe('IK_F');
    expect(setup({}, { 'test:a': 'IK_J' }).registry.keyOf('test:a')).toBe(
      'IK_J',
    );
    expect(
      setup({ 'test:a': 'IK_U' }, { 'test:a': 'IK_J' }).registry.keyOf(
        'test:a',
      ),
    ).toBe('IK_U');
    expect(setup({ 'test:a': null }).registry.keyOf('test:a')).toBeNull();
    expect(
      setup({ 'test:a': 'IK_Escape' }, { 'test:a': 'IK_Bogus' }).registry.keyOf(
        'test:a',
      ),
    ).toBe('IK_F');
  });
  it('rejects forbidden keys, replaces all conflicts, resets to config', () => {
    const { registry, a } = setup({}, { 'test:a': 'IK_U' });
    registry.register('other', { ...a, id: 'other:b' });
    registry.register('other', { ...a, id: 'other:c' });
    expect(registry.bind(a.id, 'IK_Escape')).toEqual({
      ok: false,
      reason: 'forbidden',
    });
    expect(registry.bind(a.id, 'IK_F')).toEqual({
      ok: false,
      reason: 'conflict',
      with: 'other:b',
    });
    expect(registry.bind(a.id, 'IK_F', { replace: true })).toEqual({
      ok: true,
    });
    expect(registry.keyOf('other:b')).toBeNull();
    expect(registry.keyOf('other:c')).toBeNull();
    registry.reset(a.id);
    expect(registry.keyOf(a.id)).toBe('IK_U');
  });
  it('keeps preferences after owner removal and releases held actions once', () => {
    const { registry, a } = setup();
    registry.bind(a.id, 'IK_J');
    registry.press('IK_J', allow);
    registry.releaseOwner('test');
    registry.releaseAll();
    expect(a.onRelease).toHaveBeenCalledOnce();
    expect(registry.list()).toEqual([]);
    registry.register('test', a);
    expect(registry.keyOf(a.id)).toBe('IK_J');
  });
  it('guards presses, suppresses repeats and releases despite changed guard/binding', () => {
    const { registry, a } = setup();
    registry.press('IK_F', { allowed: () => false });
    expect(a.onPress).not.toHaveBeenCalled();
    registry.release('IK_F');
    registry.press('IK_F', allow);
    registry.press('IK_F', allow);
    registry.bind(a.id, 'IK_J');
    registry.release('IK_F');
    expect(a.onPress).toHaveBeenCalledOnce();
    expect(a.onRelease).toHaveBeenCalledOnce();
  });
  it('isolates throwing handlers on the same key', () => {
    const { registry, a, log } = setup();
    a.onPress.mockImplementation(() => {
      throw Error('bad');
    });
    const other = vi.fn();
    registry.register('other', { ...a, id: 'other:b', onPress: other });
    registry.press('IK_F', allow);
    expect(other).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalled();
  });
  it('caps quick emotes and removes their binding', () => {
    const { registry } = setup();
    const emote = registry.addQuickEmote('wave', false);
    if (!emote) throw new Error('Expected quick emote');
    for (let i = 1; i < 10; i++) registry.addQuickEmote('wave', false);
    expect(registry.addQuickEmote('wave', false)).toBeUndefined();
    registry.removeQuickEmote(emote.id);
    expect(registry.quickEmotes()).toHaveLength(9);
  });
});
