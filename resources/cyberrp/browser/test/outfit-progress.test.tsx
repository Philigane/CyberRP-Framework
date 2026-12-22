// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { OutfitProgressBar } from '../src/components/outfit-progress';
import { ui } from '../src/store/ui';

afterEach(() => { cleanup(); ui.outfitProgress = null; ui.locale = 'fr'; vi.useRealTimers(); });
it('starts at the elapsed time without focus and hides on cancellation', async () => {
  vi.useFakeTimers();
  ui.outfitProgress = { startedAt: Date.now() - 1500, ms: 3000 };
  render(<OutfitProgressBar />);
  const bar = screen.getByRole('progressbar', { name: 'Changement de tenue…' });
  expect(bar.style.animationDelay).toBe('-1500ms');
  expect(bar.style.animationDuration).toBe('3000ms');
  expect(document.activeElement).toBe(document.body);
  await act(async () => { ui.outfitProgress = null; });
  expect(screen.queryByRole('progressbar')).toBeNull();
});
it('expires at the deadline even when the end message is late', async () => {
  vi.useFakeTimers();
  ui.locale = 'en';
  ui.outfitProgress = { startedAt: Date.now(), ms: 3000 };
  render(<OutfitProgressBar />);
  expect(screen.getByText('Changing outfit…')).toBeTruthy();
  await act(async () => { vi.advanceTimersByTime(3000); });
  expect(screen.queryByRole('progressbar')).toBeNull();
});
