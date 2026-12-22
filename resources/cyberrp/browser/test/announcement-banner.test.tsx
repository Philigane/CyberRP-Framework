// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/use-t', () => ({ useT: () => (key: string) => key }));

const { AnnouncementBanner } = await import('../src/components/announcement-banner');
const { ui, uiActions } = await import('../src/store/ui');

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  uiActions.dismissAnnouncement();
  ui.announcements = [];
  ui.loadingScreen = null;
});

describe('announcement banner', () => {
  it('shows an announcement for 8 seconds, then the next one', async () => {
    render(<AnnouncementBanner />);
    await act(async () => {
      uiActions.pushAnnouncement({ scope: 'server', text: 'Premier', from: 'Admin' });
      uiActions.pushAnnouncement({ scope: 'player', text: 'Second', from: 'Admin' });
    });
    expect(screen.getByText('Premier')).toBeTruthy();
    expect(screen.queryByText('Second')).toBeNull();
    expect(screen.getByText('admin.announce.bannerServer')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(7999); });
    expect(screen.getByText('Premier')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.queryByText('Premier')).toBeNull();
    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.getByText('admin.announce.bannerPlayer')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(8000); });
    expect(screen.queryByText('Second')).toBeNull();
  });

  it('renders the text as plain text, never as markup', async () => {
    render(<AnnouncementBanner />);
    await act(async () => { uiActions.pushAnnouncement({ scope: 'server', text: '<img src=x onerror=alert(1)>', from: 'Admin' }); });
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });

  it('stays hidden during the loading screen', async () => {
    ui.loadingScreen = {} as never;
    render(<AnnouncementBanner />);
    act(() => { uiActions.pushAnnouncement({ scope: 'server', text: 'Caché', from: 'Admin' }); });
    expect(screen.queryByText('Caché')).toBeNull();
  });

  it('shows a warning announcement with the warning title and a yellow border', async () => {
    render(<AnnouncementBanner />);
    await act(async () => { uiActions.pushAnnouncement({ scope: 'player', text: 'Stop', from: 'Admin', warning: true }); });
    expect(screen.getByText('admin.announce.bannerWarning')).toBeTruthy();
    expect(screen.getByRole('status').className).toContain('border-yellow');
  });

  it('keeps the red border and plain title for a simple player announcement', async () => {
    render(<AnnouncementBanner />);
    await act(async () => { uiActions.pushAnnouncement({ scope: 'player', text: 'Salut', from: 'Admin' }); });
    expect(screen.getByText('admin.announce.bannerPlayer')).toBeTruthy();
    expect(screen.getByRole('status').className).toContain('border-red');
  });
});
