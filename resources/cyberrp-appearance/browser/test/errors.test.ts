import { describe, expect, it } from 'vitest';
import { isServerRefusal, retryKind } from '../src/lib/errors';

describe('retryKind', () => {
  it('repeats the action that failed', () => {
    expect(retryKind('appearance.error_forbidden')).toBe('action');
    expect(retryKind('appearance.error_generic')).toBe('action');
  });

  it('re-opens the editor when the editor itself failed', () => {
    expect(retryKind('appearance.error_reconnect')).toBe('editor');
    expect(retryKind('appearance.error_editor_timeout')).toBe('editor');
  });

  it('offers nothing when the creation session is over', () => {
    expect(retryKind('appearance.no_session')).toBe('none');
    expect(retryKind(undefined)).toBe('none');
  });
});

describe('isServerRefusal', () => {
  it('tells a refusal from a failure that never reached the server', () => {
    expect(isServerRefusal('appearance.error_garment_slot')).toBe(true);
    expect(isServerRefusal('appearance.error_forbidden')).toBe(true);
    expect(isServerRefusal('appearance.error_generic')).toBe(false);
    expect(isServerRefusal('appearance.error_reconnect')).toBe(false);
    expect(isServerRefusal(undefined)).toBe(false);
  });
});
