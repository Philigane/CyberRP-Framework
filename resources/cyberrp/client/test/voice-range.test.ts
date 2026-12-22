import { describe, expect, it, vi } from 'vitest';
import { EInputAction, EInputKey } from '@cybermp/client-types/enums';
import { nextVoiceRange, voiceRangeProfile } from '../../shared/voice-range';
import { VOICE_RANGE_STORAGE_KEY, createVoiceRange, voiceRangeKey } from '../src/voice-range';

function memoryStorage(initial: Record<string, string> = {}) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    get: (key: string) => data[key] ?? '',
    set: (key: string, value: string) => { data[key] = value; },
    delete: (key: string) => { delete data[key]; },
    save: vi.fn(),
  };
}

describe('voice ranges', () => {
  it('cycles whisper, normal, shout, yell', () => {
    expect(nextVoiceRange('whisper')).toBe('normal');
    expect(nextVoiceRange('normal')).toBe('shout');
    expect(nextVoiceRange('shout')).toBe('yell');
    expect(nextVoiceRange('yell')).toBe('whisper');
  });

  it('uses the talk animation for whisper and normal, shout for shout and yell', () => {
    expect(voiceRangeProfile).toEqual({ whisper: 'talk', normal: 'talk', shout: 'shout', yell: 'shout' });
  });
});

describe('voice range control', () => {
  it('starts on normal, hidden, and shows the range once visible', () => {
    const show = vi.fn();
    const range = createVoiceRange({ storage: memoryStorage(), canCycle: () => true, show });
    expect(range.get()).toBe('normal');
    range.setVisible(true);
    expect(show).toHaveBeenLastCalledWith('normal');
    range.setVisible(false);
    expect(show).toHaveBeenLastCalledWith(null);
  });

  it('cycles on the range key press, remembers it, and ignores other keys', () => {
    const storage = memoryStorage();
    const show = vi.fn();
    const range = createVoiceRange({ storage, canCycle: () => true, show });
    range.setVisible(true);
    expect(range.onKey(EInputAction.IACT_Release, voiceRangeKey)).toBe(false);
    expect(range.onKey(EInputAction.IACT_Press, EInputKey.IK_F6)).toBe(false);
    expect(range.onKey(EInputAction.IACT_Press, voiceRangeKey)).toBe(true);
    expect(range.get()).toBe('shout');
    expect(show).toHaveBeenLastCalledWith('shout');
    expect(storage.data[VOICE_RANGE_STORAGE_KEY]).toBe('shout');
    expect(createVoiceRange({ storage, canCycle: () => true, show: () => {} }).get()).toBe('shout');
  });

  it('reads a JSON-encoded saved range and falls back on bad values', () => {
    const show = () => {};
    expect(createVoiceRange({ storage: memoryStorage({ [VOICE_RANGE_STORAGE_KEY]: '"yell"' }), canCycle: () => true, show }).get()).toBe('yell');
    expect(createVoiceRange({ storage: memoryStorage({ [VOICE_RANGE_STORAGE_KEY]: 'loud' }), canCycle: () => true, show }).get()).toBe('normal');
  });

  it('does not cycle while hidden or when a menu blocks it', () => {
    let allowed = false;
    const range = createVoiceRange({ storage: memoryStorage(), canCycle: () => allowed, show: () => {} });
    expect(range.onKey(EInputAction.IACT_Press, voiceRangeKey)).toBe(false);
    range.setVisible(true);
    expect(range.onKey(EInputAction.IACT_Press, voiceRangeKey)).toBe(false);
    allowed = true;
    expect(range.onKey(EInputAction.IACT_Press, voiceRangeKey)).toBe(true);
  });
});
