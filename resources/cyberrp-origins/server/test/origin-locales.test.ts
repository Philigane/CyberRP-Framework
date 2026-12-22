import type { CreationSession } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { loadOriginConfig } from '../src/config';
import { createOriginStep } from '../src/origin-step';

const session = (locale: string): CreationSession => ({
  playerId: 7, stepId: 'origin', locale, completed: {},
  complete: vi.fn(), back: vi.fn(), updateDraft: vi.fn(),
});

describe('origins in any language', () => {
  it('accepts {fr, en}, {fr, en, de} and refuses an empty or misnamed text', () => {
    const base = { id: 'mox', description: { fr: 'd' } };
    expect(() => loadOriginConfig({ origins: [{ ...base, name: { fr: 'a', en: 'b' } }] })).not.toThrow();
    expect(() => loadOriginConfig({ origins: [{ ...base, name: { fr: 'a', en: 'b', de: 'c' } }] })).not.toThrow();
    expect(() => loadOriginConfig({ origins: [{ ...base, name: {} }] })).toThrow();
    expect(() => loadOriginConfig({ origins: [{ ...base, name: { French: 'a' } }] })).toThrow();
  });

  it('falls back to the server default and sends the page its texts', () => {
    const config = loadOriginConfig({
      origins: [{ id: 'mox', name: { fr: 'Les Mox', en: 'Mox', de: 'Die Mox' }, description: { fr: 'FR m', en: 'EN m' } }],
    });
    const view = { show: vi.fn(), hide: vi.fn() };
    const step = createOriginStep({
      config, view, defaultLocale: () => 'fr', texts: (locale) => ({ heading: `heading-${locale}` }),
    });
    step.start(session('de'), undefined);
    expect(view.show).toHaveBeenCalledWith(7, {
      locale: 'de',
      texts: { heading: 'heading-de' },
      origins: [{ id: 'mox', name: 'Die Mox', description: 'FR m' }],
    });
  });
});
