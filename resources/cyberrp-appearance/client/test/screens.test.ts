import { describe, expect, it, vi } from 'vitest';
import { createScreens } from '../src/screens';

function setup() {
  const page = {
    editorState: vi.fn(),
    wardrobeState: vi.fn(),
    error: vi.fn(),
    cover: vi.fn(),
    hide: vi.fn(),
  };
  const screens = createScreens({ cef: { setFocus: vi.fn() } } as never, page);
  screens.onPageReady();
  return { page, screens };
}

describe('screens cover', () => {
  it('sends the session locale with the cover', () => {
    const t = setup();
    t.screens.cover(true, 'fr');
    expect(t.page.cover).toHaveBeenLastCalledWith({ on: true, locale: 'fr' });
  });

  it('keeps the last locale it was given, and sends none before any', () => {
    const t = setup();
    expect(t.page.cover).toHaveBeenLastCalledWith({ on: false });
    t.screens.cover(true, 'fr');
    t.screens.cover(false);
    expect(t.page.cover).toHaveBeenLastCalledWith({ on: false, locale: 'fr' });
  });
});
