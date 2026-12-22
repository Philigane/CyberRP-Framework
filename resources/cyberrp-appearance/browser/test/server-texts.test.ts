import { describe, expect, it } from 'vitest';
import { label, optionLabel, translate } from '../src/i18n';
import { ui, uiActions } from '../src/store';

describe('appearance page texts from the server', () => {
  it('uses the texts and default language the server sent', () => {
    uiActions.editorState({
      locale: 'de',
      texts: { title_appearance: 'Aussehen' },
      defaultLocale: 'fr',
      sex: 'female',
      options: [],
    });
    expect(ui.locale).toBe('de');
    expect(translate('de', 'title_appearance')).toBe('Aussehen');
    expect(translate('de', 'title_outfit')).toBe('Outfit');
    expect(label('de', 'title_appearance', 'x')).toBe('Aussehen');
    expect(optionLabel({ fr: 'Yeux', en: 'Eyes' }, 'de')).toBe('Yeux');
    expect(optionLabel({ fr: 'Yeux', en: 'Eyes', de: 'Augen' }, 'de')).toBe('Augen');
  });

  it('fr and en keep the bundled texts', () => {
    uiActions.editorState({ locale: 'fr', sex: 'female', options: [] });
    expect(translate('fr', 'title_appearance')).toBe('Apparence');
  });
});
