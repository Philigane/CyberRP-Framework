import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';
import { ui, uiActions } from '../src/store/ui';

describe('texts sent by the server', () => {
  it('replace the bundled dictionary for their language', () => {
    uiActions.setLocale({
      locale: 'de',
      defaultLocale: 'fr',
      locales: [
        { code: 'fr', name: 'Français' },
        { code: 'de', name: 'Deutsch' },
      ],
      texts: { 'keys.title': 'Tastenbelegung' },
    });
    expect(ui.locale).toBe('de');
    expect(ui.locales.map((l) => l.name)).toEqual(['Français', 'Deutsch']);
    expect(translate('de', 'keys.title')).toBe('Tastenbelegung');
    // a key the server did not send: bundled English
    expect(translate('de', 'keys.close')).toBe('Close');
    expect(translate('fr', 'keys.title')).toBe('Raccourcis');
  });

  it('without texts, fr and en use the bundled files', () => {
    uiActions.setLocale({ locale: 'en', defaultLocale: 'fr', locales: [], texts: {} });
    expect(translate('en', 'keys.title')).toBe('Keybinds');
  });
});
