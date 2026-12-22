import { describe, expect, it } from 'vitest';
import { en, fr } from '../src/i18n';

describe('origins i18n', () => {
  it('has the same keys in French and English', () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });
  it('defines the step title', () => {
    expect(fr.step_title).toBeTruthy();
    expect(en.step_title).toBeTruthy();
  });
});
