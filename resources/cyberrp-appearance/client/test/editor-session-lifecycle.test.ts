import { describe, expect, it, vi } from 'vitest';
import { createEditorSession, type EditorPayload } from '../src/editor-session';

const PAYLOAD: EditorPayload = {
  locale: 'fr',
  sex: 'male',
  options: [
    { category: 'head', slot: 2, name: 'hairstyle', group: 'hair', label: { fr: 'C', en: 'H' }, blockedValues: [] },
  ],
  start: [{ category: 'head', slot: 2, name: 'hairstyle', index: 1 }],
  draft: [{ category: 'head', slot: 2, name: 'hairstyle', index: 3 }],
};

function setup(opts: { resetAt?: number; manualWait?: boolean } = {}) {
  let elapsed = 0;
  let reset = false;
  let index = 0;
  const waits: (() => void)[] = [];
  const ui = { editorState: vi.fn(), error: vi.fn(), hide: vi.fn() };
  const showUi = vi.fn();
  const hideNativeUi = vi.fn(() => showUi);
  const editorOpen = vi.fn(async () => 0);
  const session = createEditorSession({
    editor: { open: editorOpen, confirm: vi.fn(() => true), isOpen: () => true, leave: vi.fn(() => 'nothing to leave'), whenClosed: (fn: () => void) => fn(), onReady: () => {} },
    options: {
      isReady: () => true,
      read: () => [{ category: 'head', slot: 2, name: 'hairstyle', index }],
      apply: (saved) => {
        let applied = 0;
        for (const s of saved) {
          if (s.slot === 2 && index !== s.index) {
            index = s.index;
            applied++;
          }
        }
        return { applied };
      },
      set: (_c, _s, i) => {
        index = i;
      },
      count: () => 6,
    },
    ui,
    server: {
      submitAppearance: vi.fn(async () => ({ ok: true as const })),
      updateDraft: vi.fn(),
      setBodySex: vi.fn(async () => ({ ok: true as const })),
    },
    bodySex: {
      current: () => 'male' as const,
      editorOpen: () => true,
      transgenderAllowed: () => true,
      apply: () => ({ ok: true, after: 'female' as const, log: [] }),
      switchGender: async () => true,
    },
    catalog: { options: [], defaults: { male: [], female: [] } },
    hideNativeUi,
    wait: (ms) => {
      elapsed += ms;
      if (opts.resetAt !== undefined && !reset && elapsed >= opts.resetAt) {
        reset = true;
        index = 0; // the game re-initializes its options
      }
      return opts.manualWait ? new Promise<void>((resolve) => waits.push(resolve)) : Promise.resolve();
    },
    random: Math.random,
    log: () => {},
  });
  const flush = async () => {
    for (let i = 0; i < 30; i++) {
      await Promise.resolve();
      for (const resolve of waits.splice(0)) resolve();
    }
  };
  return { session, ui, showUi, hideNativeUi, flush, editorOpen };
}

describe('editor session lifecycle', () => {
  it('re-reads at 2 s and applies the draft again when the game reset the options', async () => {
    const t = setup({ resetAt: 1500 });
    await t.session.open(PAYLOAD);
    expect(t.ui.editorState.mock.calls.at(-1)![0].options[0].index).toBe(3);
  });

  it('a closed editor is not shown again by an initialization still running', async () => {
    const t = setup({ manualWait: true });
    const opening = t.session.open(PAYLOAD);
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(t.hideNativeUi).toHaveBeenCalledTimes(1);
    t.session.close();
    await t.flush();
    await opening;
    expect(t.ui.editorState).not.toHaveBeenCalled();
    expect(t.showUi).toHaveBeenCalled();
  });

  it('hides the native interface before the editor opens (its menu may show before the puppet is ready)', async () => {
    const t = setup();
    const order: string[] = [];
    t.hideNativeUi.mockImplementation(() => {
      order.push('hide');
      return t.showUi;
    });
    t.editorOpen.mockImplementation(async () => {
      order.push('open');
      return 0;
    });
    await t.session.open(PAYLOAD);
    expect(order.slice(0, 2)).toEqual(['hide', 'open']);
    expect(t.hideNativeUi).toHaveBeenCalledTimes(1);
  });

  it('a second open does not leak the first native interface restore', async () => {
    const t = setup({ manualWait: true });
    const first = t.session.open(PAYLOAD);
    await Promise.resolve();
    await Promise.resolve();
    const second = t.session.open(PAYLOAD);
    await t.flush();
    await Promise.all([first, second]);
    t.session.close();
    expect(t.showUi.mock.calls.length).toBeGreaterThanOrEqual(t.hideNativeUi.mock.calls.length);
    expect(t.ui.editorState).toHaveBeenCalledTimes(1);
  });
});
