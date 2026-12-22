// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { set } = vi.hoisted(() => ({ set: vi.fn(async (_code: string) => undefined) }));
vi.mock('../src/rpc', () => ({ server: { locale: { set: { call: set } } } }));

import { LocaleToggle } from '../src/components/locale-toggle';
import { ui, uiActions } from '../src/store/ui';

const state = (codes: [string, string][]) => ({
  locale: 'fr',
  defaultLocale: 'fr',
  locales: codes.map(([code, name]) => ({ code, name })),
  texts: {},
});

describe('LocaleToggle', () => {
  beforeEach(() => { cleanup(); set.mockClear(); });

  it('shows one button per offered language, by name', () => {
    uiActions.setLocale(state([['fr', 'Français'], ['de', 'Deutsch']]));
    render(<LocaleToggle />);
    fireEvent.click(screen.getByRole('button', { name: 'Deutsch' }));
    expect(set).toHaveBeenCalledWith('de');
    expect(ui.locale).toBe('de');
  });

  it('opens a list beyond three languages', () => {
    uiActions.setLocale(state([['fr', 'Français'], ['en', 'English'], ['de', 'Deutsch'], ['es', 'Español']]));
    render(<LocaleToggle />);
    expect(screen.queryByRole('button', { name: 'Español' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Español' }));
    expect(set).toHaveBeenCalledWith('es');
  });
});
