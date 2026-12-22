import { describe, expect, it, vi } from 'vitest';
import { createOriginScreens } from '../src/screens';

const payload = { locale: 'en' as const, origins: [{ id: 'a', name: 'A', description: 'd' }] };

function setup() {
  const setFocus = vi.fn();
  const page = { show: vi.fn(), hide: vi.fn() };
  const screens = createOriginScreens({ cef: { setFocus } } as never, page);
  return { setFocus, page, screens };
}

describe('origin screens', () => {
  it('waits for the page, then pushes the origin list with the payload locale', () => {
    const { page, screens } = setup();
    screens.show(payload);
    expect(page.show).not.toHaveBeenCalled();
    screens.onPageReady();
    expect(page.show).toHaveBeenCalledWith(payload);
  });

  it('takes the mouse on show and gives it back on hide', () => {
    const { setFocus, page, screens } = setup();
    screens.onPageReady();
    screens.show(payload);
    expect(setFocus).toHaveBeenLastCalledWith(true, true);
    screens.hide();
    expect(setFocus).toHaveBeenLastCalledWith(false, false);
    expect(page.hide).toHaveBeenCalled();
  });

  it('does not repeat a focus change', () => {
    const { setFocus, screens } = setup();
    screens.show(payload);
    screens.show(payload);
    expect(setFocus).toHaveBeenCalledTimes(1);
  });

  it('keeps the page alive when a push fails', () => {
    const { page, screens } = setup();
    page.show.mockImplementation(() => {
      throw new Error('boom');
    });
    screens.onPageReady();
    expect(() => screens.show(payload)).not.toThrow();
  });
});
