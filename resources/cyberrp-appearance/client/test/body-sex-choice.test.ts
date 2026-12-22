import { describe, expect, it } from 'vitest';
import { planBodySexChoice } from '../src/game/body-sex-choice';

describe('planBodySexChoice', () => {
  it('switches when the body has another sex', () => {
    const plan = planBodySexChoice({
      current: 'male',
      desired: 'female',
      editorOpen: true,
      transgenderAllowed: true,
    });
    expect(plan.action).toBe('switch');
    expect(plan.desired).toBe('female');
    expect(plan.current).toBe('male');
  });

  it('does nothing when the body already has the wanted sex', () => {
    const plan = planBodySexChoice({
      current: 'female',
      desired: 'female',
      editorOpen: true,
      transgenderAllowed: true,
    });
    expect(plan.action).toBe('already');
  });

  it('refuses when the mirror editor is closed', () => {
    const plan = planBodySexChoice({
      current: 'male',
      desired: 'female',
      editorOpen: false,
      transgenderAllowed: true,
    });
    expect(plan.action).toBe('refuse_editor_closed');
  });

  it('refuses when the game forbids the switch', () => {
    const plan = planBodySexChoice({
      current: 'male',
      desired: 'female',
      editorOpen: true,
      transgenderAllowed: false,
    });
    expect(plan.action).toBe('refuse_transgender');
  });

  it('checks the editor before the game setting', () => {
    const plan = planBodySexChoice({
      current: 'male',
      desired: 'female',
      editorOpen: false,
      transgenderAllowed: false,
    });
    expect(plan.action).toBe('refuse_editor_closed');
  });

  it('switches when the sex of the body is unknown', () => {
    const plan = planBodySexChoice({
      current: undefined,
      desired: 'female',
      editorOpen: true,
      transgenderAllowed: true,
    });
    expect(plan.action).toBe('switch');
  });
});
