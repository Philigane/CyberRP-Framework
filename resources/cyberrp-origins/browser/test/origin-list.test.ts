import { describe, expect, it } from 'vitest';
import { originListView, type OriginShowPayload } from '../src/lib/origin-list';

const payload = (draftId?: string, locale: 'fr' | 'en' = 'fr'): OriginShowPayload => ({
  locale,
  origins: [
    { id: 'arasaka', name: 'Arasaka', description: 'Corporation' },
    { id: 'nomads', name: 'Nomades', description: 'Clans', logo: 'nomads.png' },
    { id: 'netrunners', name: 'Netrunners', description: 'Reseau' },
  ],
  ...(draftId === undefined ? {} : { draft: { originId: draftId } }),
});

describe('originListView', () => {
  it('keeps the order of the server', () => {
    const view = originListView(payload(), 'fr');
    expect(view.items.map((i) => i.id)).toEqual(['arasaka', 'nomads', 'netrunners']);
    expect(view.items[1]?.logo).toBe('nomads.png');
    expect(view.items[0]).not.toHaveProperty('logo');
  });

  it('starts with the origin of the draft selected', () => {
    const view = originListView(payload('nomads'), 'fr');
    expect(view.selectedId).toBe('nomads');
    expect(view.canContinue).toBe(true);
  });

  it('ignores a draft id the list does not contain', () => {
    const view = originListView(payload('gone'), 'en');
    expect(view.selectedId).toBeUndefined();
    expect(view.canContinue).toBe(false);
  });

  it('has no selection without a draft', () => {
    const view = originListView(payload(), 'en');
    expect(view.selectedId).toBeUndefined();
    expect(view.canContinue).toBe(false);
  });

  it('can continue once the player picks a origin', () => {
    const view = originListView(payload(), 'en', 'nomads');
    expect(view.selectedId).toBe('nomads');
    expect(view.canContinue).toBe(true);
  });

  it('a pick replaces the origin of the draft', () => {
    const view = originListView(payload('arasaka'), 'en', 'netrunners');
    expect(view.selectedId).toBe('netrunners');
    expect(view.canContinue).toBe(true);
  });

  it('cannot continue with a picked id the list does not contain', () => {
    const view = originListView(payload(), 'en', 'gone');
    expect(view.canContinue).toBe(false);
  });

  it('carries the texts of the locale', () => {
    const fr = payload(undefined, 'fr');
    const en = payload(undefined, 'en');
    expect(originListView(fr, fr.locale).texts.confirm).toBe('Continuer');
    expect(originListView(en, en.locale).texts.confirm).toBe('Continue');
  });
});
