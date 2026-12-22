import { describe, expect, it, vi } from 'vitest';
import { coreText, coreUiText } from '../../shared/core-texts';
import { resolveText } from '../../shared/ui';
import { buildHandlers } from '../src/handlers';

describe('setLocale from the server', () => {
  it('saves the code, keeps the texts for the client labels and passes the state to the page', () => {
    const save = vi.fn();
    const setLocale = vi.fn();
    const handlers = buildHandlers({
      screens: { setLocale } as never,
      locales: { save },
    } as never);
    const state = {
      locale: 'de',
      defaultLocale: 'en',
      locales: [{ code: 'de', name: 'Deutsch' }],
      texts: { 'client.leave': 'Verlassen' },
    };
    handlers.setLocale(state);
    expect(save).toHaveBeenCalledWith('de');
    expect(setLocale).toHaveBeenCalledWith(state);
    expect(coreText('client.leave', 'de')).toBe('Verlassen');
    expect(coreUiText('client.leave')).toMatchObject({ fr: 'Quitter', en: 'Leave', de: 'Verlassen' });
    // a multi-language text without German falls back to the server default
    expect(resolveText({ fr: 'Oui', en: 'Yes' }, 'de')).toBe('Yes');
  });
});

describe('setLocale and the game language (lot 11h-2)', () => {
  it('passes the language and the server options to the game language', () => {
    const apply = vi.fn();
    const handlers = buildHandlers({ screens: { setLocale: vi.fn() } as never, locales: { save: vi.fn() }, nativeLanguage: { apply } } as never);
    const native = { enabled: true, map: { es: 'es-mx' } };
    handlers.setLocale({ locale: 'es', defaultLocale: 'fr', locales: [], texts: {}, native });
    expect(apply).toHaveBeenCalledWith('es', native);
  });
});
