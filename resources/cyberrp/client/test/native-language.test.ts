import { describe, expect, it, vi } from 'vitest';
import { createNativeLanguage, gameLanguage } from '../src/native-language';

const GAME = ['pl-pl', 'en-us', 'es-es', 'fr-fr', 'it-it', 'de-de', 'es-mx', 'kr-kr', 'zh-cn', 'ru-ru', 'pt-br', 'jp-jp', 'zh-tw', 'ar-ar', 'cz-cz', 'hu-hu', 'tr-tr', 'th-th', 'ua-ua'];

describe('gameLanguage', () => {
  it('maps a language code to the game language', () => {
    expect(gameLanguage('fr', GAME)).toBe('fr-fr');
    expect(gameLanguage('en', GAME)).toBe('en-us');
    expect(gameLanguage('de', GAME)).toBe('de-de');
    expect(gameLanguage('pt', GAME)).toBe('pt-br');
    expect(gameLanguage('pt-BR', GAME)).toBe('pt-br');
    expect(gameLanguage('es', GAME)).toBe('es-es');
    expect(gameLanguage('ko', GAME)).toBe('kr-kr');
    expect(gameLanguage('ja', GAME)).toBe('jp-jp');
    expect(gameLanguage('cs', GAME)).toBe('cz-cz');
    expect(gameLanguage('uk', GAME)).toBe('ua-ua');
    expect(gameLanguage('xx', GAME)).toBeUndefined();
  });
  it('takes a forced game language first, when the game has it', () => {
    expect(gameLanguage('es', GAME, { es: 'es-mx' })).toBe('es-mx');
    expect(gameLanguage('es', GAME, { es: 'xx-xx' })).toBe('es-es');
  });
});

function setup(current = 'fr-fr', saved?: string, lastSet?: string) {
  let value = current;
  let stored = saved;
  let set = lastSet ?? (saved ? current : undefined);
  let readable = true;
  const game = { read: () => (readable ? { value, values: GAME } : undefined), set: vi.fn((v: string) => { value = v; return true; }) };
  const store = { load: () => stored, save: (v: string) => { stored = v; }, clear: () => { stored = undefined; } };
  const setStore = { load: () => set, save: (v: string) => { set = v; }, clear: () => { set = undefined; } };
  const native = createNativeLanguage({ game, saved: store, lastSet: setStore, log: () => {} });
  return { native, game, value: () => value, stored: () => stored,
    playerPicks: (v: string) => { value = v; }, unreadable: () => { readable = false; } };
}

describe('native language', () => {
  it('follows the player language and keeps the original one', () => {
    const t = setup();
    t.native.apply('en', { enabled: true, map: {} });
    expect(t.value()).toBe('en-us');
    expect(t.stored()).toBe('fr-fr');
    t.native.apply('de', { enabled: true, map: {} });
    expect(t.value()).toBe('de-de');
    expect(t.stored()).toBe('fr-fr');
  });
  it('puts the original language back and forgets it', () => {
    const t = setup();
    t.native.apply('en', { enabled: true, map: {} });
    t.native.restore();
    expect(t.value()).toBe('fr-fr');
    expect(t.stored()).toBeUndefined();
  });
  it('changes nothing when the language already matches or the game lacks it', () => {
    const t = setup();
    t.native.apply('fr', { enabled: true, map: {} });
    t.native.apply('xx', { enabled: true, map: {} });
    expect(t.game.set).not.toHaveBeenCalled();
    expect(t.stored()).toBeUndefined();
  });
  it('keeps the language remembered before a crash', () => {
    const t = setup('en-us', 'fr-fr');
    t.native.apply('de', { enabled: true, map: {} });
    expect(t.stored()).toBe('fr-fr');
    t.native.restore();
    expect(t.value()).toBe('fr-fr');
  });
  it('when turned off, changes nothing and puts a remembered language back', () => {
    const t = setup('en-us', 'fr-fr');
    t.native.apply('de', { enabled: false, map: {} });
    expect(t.value()).toBe('fr-fr');
    expect(t.stored()).toBeUndefined();
  });
});

describe('native language and the player own choice', () => {
  it('leaves a language the player picked in the options during the session', () => {
    const t = setup();
    t.native.apply('en', { enabled: true, map: {} });
    t.playerPicks('it-it');
    t.native.restore();
    expect(t.value()).toBe('it-it');
    expect(t.stored()).toBeUndefined();
  });
  it('drops an original kept since a crash when the player has picked another language since', () => {
    const t = setup('en-us', 'fr-fr', 'de-de');
    t.native.apply('de', { enabled: true, map: {} });
    expect(t.value()).toBe('de-de');
    expect(t.stored()).toBe('en-us');
    t.native.restore();
    expect(t.value()).toBe('en-us');
  });
  it('keeps the original when the game cannot be read at restore time', () => {
    const t = setup();
    t.native.apply('en', { enabled: true, map: {} });
    t.unreadable();
    t.native.restore();
    expect(t.stored()).toBe('fr-fr');
  });
});
