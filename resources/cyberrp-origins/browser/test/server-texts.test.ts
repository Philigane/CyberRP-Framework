import { describe, expect, it } from 'vitest';
import { setServerTexts, translate } from '../src/i18n';

describe('origins page texts', () => {
  it('uses the texts the server sent, then the bundled English', () => {
    setServerTexts('de', { heading: 'Wähle deine Herkunft' });
    expect(translate('de', 'heading')).toBe('Wähle deine Herkunft');
    expect(translate('de', 'origins.confirm')).toBe('Continue');
    setServerTexts('fr', undefined);
    expect(translate('fr', 'confirm')).toBe('Continuer');
  });
});
