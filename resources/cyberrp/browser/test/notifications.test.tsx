import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Notifications } from '../src/components/notifications';
import { ui, uiActions } from '../src/store/ui';

const push = (
  text: string,
  durationMs = 5000,
  tone: 'info' | 'success' | 'warning' | 'error' = 'info',
) => uiActions.pushNotification({ text, tone, durationMs });

describe('notifications', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    ui.notifications = [];
    ui.loadingScreen = null;
    ui.maxNotifications = 5;
  });

  it('keeps five, the newest on top, the oldest leaving', () => {
    for (let i = 1; i <= 6; i++) push(`n${i}`);
    expect(ui.notifications.map((n) => n.text)).toEqual([
      'n6',
      'n5',
      'n4',
      'n3',
      'n2',
    ]);
    const html = renderToStaticMarkup(<Notifications />);
    expect(html.indexOf('n6')).toBeLessThan(html.indexOf('n2'));
    expect(html).not.toContain('n1');
  });
  it('keeps the number set by the server config (notifications.max)', () => {
    ui.maxNotifications = 2;
    for (let i = 1; i <= 4; i++) push(`n${i}`);
    expect(ui.notifications.map((n) => n.text)).toEqual(['n4', 'n3']);
  });
  it('each leaves after its duration', () => {
    push('short', 1000);
    push('long', 8000);
    vi.advanceTimersByTime(1000);
    expect(ui.notifications.map((n) => n.text)).toEqual(['long']);
    vi.advanceTimersByTime(7000);
    expect(ui.notifications).toEqual([]);
  });
  it('marks the tone for the border colour and shows the title', () => {
    uiActions.pushNotification({
      text: 'Refusé',
      title: 'Banque',
      tone: 'error',
      durationMs: 5000,
    });
    const html = renderToStaticMarkup(<Notifications />);
    expect(html).toContain('data-tone="error"');
    expect(html).toContain('border-l-hot');
    expect(html).toContain('Banque');
  });
  it('translates page notices given as keys', () => {
    uiActions.setNotice('vehicles.notice.locked', 2500, 'success');
    expect(renderToStaticMarkup(<Notifications />)).toContain(
      'Véhicule verrouillé',
    );
  });
  it('is hidden while a loading screen is up', () => {
    push('hello');
    ui.loadingScreen = { title: 'loading.character' };
    expect(renderToStaticMarkup(<Notifications />)).toBe('');
  });
});
