import { describe, expect, it, vi } from 'vitest';
import { createNotifier, noticeTone } from '../../src/ui/notify';
import {
  notificationSchema,
  resolvedNotificationSchema,
} from '../../src/ui/schemas';

function setup(locale: 'fr' | 'en' = 'fr') {
  const send = vi.fn();
  const log = vi.fn();
  const notifier = createNotifier({
    send,
    locale: () => locale,
    log,
    defaultSeconds: () => 5,
  });
  return { send, log, notifier };
}

describe('server notifications', () => {
  it('reads the default duration from the config at each notification', () => {
    const send = vi.fn();
    let seconds = 5;
    const notifier = createNotifier({
      send,
      locale: () => 'fr',
      log: vi.fn(),
      defaultSeconds: () => seconds,
    });
    seconds = 12;
    notifier.notify(3, { text: 'Salut' });
    expect(send).toHaveBeenCalledWith(3, {
      text: 'Salut',
      tone: 'info',
      durationMs: 12000,
    });
  });
  it('resolves { fr, en } in the player language, info and 5 s by default', () => {
    const { send, notifier } = setup('en');
    notifier.notify(7, { text: { fr: 'Salaire versé', en: 'Salary paid' } });
    expect(send).toHaveBeenCalledWith(7, {
      text: 'Salary paid',
      tone: 'info',
      durationMs: 5000,
    });
  });
  it('keeps the title and tone and bounds the duration to 1-30 s', () => {
    const { send, notifier } = setup();
    notifier.notify(1, {
      text: 'x',
      title: 'T',
      tone: 'error',
      durationMs: 999,
    });
    notifier.notify(1, { text: 'y', durationMs: 60000 });
    expect(send.mock.calls[0][1]).toEqual({
      text: 'x',
      title: 'T',
      tone: 'error',
      durationMs: 1000,
    });
    expect(send.mock.calls[1][1].durationMs).toBe(30000);
  });
  it('skips empty notifications', () => {
    const { send, notifier } = setup();
    notifier.notify(3, { text: 'Bonjour', tone: 'success' });
    notifier.notify(3, { text: '   ' });
    expect(send).toHaveBeenCalledTimes(1);
  });
  it('cuts a long server message to what the wire accepts', () => {
    const { send, notifier } = setup();
    notifier.notify(3, { text: 'a'.repeat(5000) });
    expect(
      resolvedNotificationSchema.safeParse(send.mock.calls[0][1]).success,
    ).toBe(true);
  });
  it('a failing send is logged, not thrown', () => {
    const log = vi.fn();
    const notifier = createNotifier({
      send: () => {
        throw new Error('gone');
      },
      locale: () => 'fr',
      log,
      defaultSeconds: () => 5,
    });
    expect(() => notifier.notify(1, { text: 'x' })).not.toThrow();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('failed'),
      expect.any(Error),
    );
  });
  it('gives older text notices an error tone when they say a refusal', () => {
    expect(noticeTone('CyberRP: action refusée.')).toBe('error');
    expect(noticeTone('CyberRP: objet donné.')).toBe('info');
  });
  it('validates what resources give', () => {
    expect(notificationSchema.safeParse({ text: '' }).success).toBe(false);
    // Lot 11h: a text in any number of languages, at least one.
    expect(notificationSchema.safeParse({ text: {} }).success).toBe(false);
    expect(notificationSchema.safeParse({ text: { FR: 'x' } }).success).toBe(false);
    expect(notificationSchema.safeParse({ text: { de: 'x' } }).success).toBe(true);
    expect(
      notificationSchema.safeParse({ text: 'x', durationMs: 999 }).success,
    ).toBe(false);
    expect(
      notificationSchema.safeParse({ text: 'x', durationMs: 30001 }).success,
    ).toBe(false);
    expect(
      notificationSchema.safeParse({
        text: 'x',
        tone: 'warning',
        durationMs: 30000,
      }).success,
    ).toBe(true);
  });
});
