import { beforeEach, describe, expect, it } from 'vitest';
import { ui, uiActions } from '../src/store';

describe('store locale', () => {
  beforeEach(() => {
    uiActions.hide();
    uiActions.cover({ on: false });
    ui.locale = 'en';
  });

  it('follows each editorState and wardrobeState', () => {
    uiActions.editorState({ locale: 'fr', options: [] });
    expect(ui.locale).toBe('fr');
    uiActions.wardrobeState({ locale: 'en', garments: [], selected: [], equipped: [] });
    expect(ui.locale).toBe('en');
  });

  it('keeps the last known locale over hide and cover, English before any message', () => {
    expect(ui.locale).toBe('en');
    uiActions.editorState({ locale: 'fr', options: [] });
    uiActions.hide();
    uiActions.cover({ on: true });
    expect(ui.locale).toBe('fr');
  });

  it('takes the locale the cover brings (after a reconnect no editor or wardrobe message comes first)', () => {
    expect(ui.locale).toBe('en');
    uiActions.cover({ on: true, locale: 'fr' });
    expect(ui.cover).toBe(true);
    expect(ui.locale).toBe('fr');
  });
});

describe('veil and loading', () => {
  it('never keeps the veil up after an error, a state or a hide', () => {
    uiActions.cover({ on: true });
    uiActions.error('appearance.error_generic');
    expect(ui.cover).toBe(false);

    uiActions.cover({ on: true });
    uiActions.editorState({ locale: 'fr', options: [] });
    expect(ui.cover).toBe(false);

    uiActions.cover({ on: true });
    uiActions.hide();
    expect(ui.cover).toBe(false);
  });

  it('clears the loading state when the server answers', () => {
    uiActions.busy(true);
    expect(ui.busy).toBe(true);
    uiActions.editorState({ locale: 'fr', options: [] });
    expect(ui.busy).toBe(false);

    uiActions.busy(true);
    uiActions.error('appearance.error_generic');
    expect(ui.busy).toBe(false);
  });
});
