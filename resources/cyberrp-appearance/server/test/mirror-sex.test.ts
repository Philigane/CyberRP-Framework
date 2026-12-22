import { describe, expect, it } from 'vitest';
import type { CreationSession } from '@cyberrp/sdk/types';
import { appearanceSex, CreationSessions } from '../src/sessions';

const sessionWith = (sex: string): CreationSession =>
  ({ playerId: 7, completed: { identity: { sex } } }) as unknown as CreationSession;

describe('appearanceSex', () => {
  it('is the identity sex when the mirror chose nothing', () => {
    expect(appearanceSex(new CreationSessions(), sessionWith('female'))).toBe('female');
  });

  it('keeps the sex chosen in the mirror over the identity one', () => {
    const sessions = new CreationSessions();
    sessions.mirrorSex.set(7, { sex: 'male', over: 'female' });
    expect(appearanceSex(sessions, sessionWith('female'))).toBe('male');
  });

  it('drops the mirror choice once the identity sex changed', () => {
    const sessions = new CreationSessions();
    sessions.mirrorSex.set(7, { sex: 'male', over: 'female' });
    expect(appearanceSex(sessions, sessionWith('male'))).toBe('male');
    expect(sessions.mirrorSex.get(7)).toBeUndefined();
  });
});
