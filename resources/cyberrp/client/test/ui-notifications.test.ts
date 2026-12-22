import { describe, expect, it, vi } from 'vitest';
import { createClientNotifier } from '../src/ui/notifications';

function setup(locale: 'fr' | 'en' = 'en') {
  const push = vi.fn();
  const log = vi.fn();
  return {
    push,
    log,
    notifier: createClientNotifier({ locale: () => locale, push, log }),
  };
}

describe('client notifications', () => {
  it('resolves a resource notification in the player language, info and 5 s by default', () => {
    const { push, notifier } = setup('en');
    notifier.notify('probe', { text: { fr: 'Bonjour', en: 'Hello' } });
    expect(push).toHaveBeenCalledWith({
      text: 'Hello',
      tone: 'info',
      durationMs: 5000,
    });
  });
  it('uses the default duration of the server config once known', () => {
    const push = vi.fn();
    let seconds = 5;
    const notifier = createClientNotifier({
      locale: () => 'fr',
      push,
      log: vi.fn(),
      defaultSeconds: () => seconds,
    });
    seconds = 8;
    notifier.notify('probe', { text: 'Salut' });
    expect(push).toHaveBeenCalledWith({
      text: 'Salut',
      tone: 'info',
      durationMs: 8000,
    });
  });
  it('writes every notification, server ones included, to the F8 log', () => {
    const { push, log, notifier } = setup();
    notifier.show({
      text: 'Salaire versé : 120 €$',
      title: 'Emploi',
      tone: 'success',
      durationMs: 5000,
    });
    expect(log).toHaveBeenCalledWith('CyberRP: Emploi: Salaire versé : 120 €$');
    expect(push).toHaveBeenCalledTimes(1);
  });
  it('logs a notification even when the page cannot draw it', () => {
    const log = vi.fn();
    const notifier = createClientNotifier({
      locale: () => 'fr',
      push: () => {
        throw new Error('no page');
      },
      log,
    });
    expect(() => notifier.notify('x', { text: 'Salut' })).not.toThrow();
    expect(log).toHaveBeenCalledWith('CyberRP: Salut');
  });
});
