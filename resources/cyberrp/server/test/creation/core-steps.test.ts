import { describe, expect, it } from 'vitest';
import { createCoreSteps } from '../../src/creation/core-steps';

const { identityStep, descriptionStep } = createCoreSteps({
  showCreation: () => {},
  tabs: () => [],
});

describe('core creation steps drafts', () => {
  it('keeps a half-filled identity form, empty fields included', () => {
    const draft = { firstname: 'Tata', lastname: 'Toto', birthdate: '', sex: '' };
    expect(identityStep.draftSchema!.safeParse(draft)).toEqual({ success: true, data: draft });
  });

  it('keeps an identity draft whose fields do not pass the final rules yet', () => {
    const draft = { firstname: 'T', birthdate: '1999-0' };
    expect(identityStep.draftSchema!.safeParse(draft).success).toBe(true);
  });

  it('refuses an identity draft that is not form data', () => {
    expect(identityStep.draftSchema!.safeParse({ firstname: 42 }).success).toBe(false);
    expect(identityStep.draftSchema!.safeParse({ firstname: 'x'.repeat(200) }).success).toBe(false);
  });

  it('keeps an empty description draft', () => {
    expect(descriptionStep.draftSchema!.safeParse({ description: '' }).success).toBe(true);
  });
});
