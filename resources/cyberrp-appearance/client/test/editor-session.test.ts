import { describe, expect, it, vi } from 'vitest';
import {
  createEditorSession,
  type EditorLike,
  type EditorPayload,
  type OptionsPort,
} from '../src/editor-session';

type Opt = { category: 'head' | 'body' | 'arms'; slot: number; name: string; index: number };
const key = (o: { category: string; slot: number }) => `${o.category}:${o.slot}`;

const VIEWS = [
  { category: 'head', slot: 1, name: 'skin_color', group: 'skin', label: { fr: 'Teint', en: 'Skin' }, blockedValues: [1] },
  { category: 'head', slot: 2, name: 'hairstyle', group: 'hair', label: { fr: 'Cheveux', en: 'Hair' }, blockedValues: [] },
  { category: 'body', slot: 0, name: 'tattoo', group: 'tattoos', label: { fr: 'Tatouage', en: 'Tattoo' }, blockedValues: [0, 1, 2] },
] as const;
const COUNTS: Record<string, number> = { 'head:1': 4, 'head:2': 5, 'body:0': 4 };

function setup(over: { submit?: () => Promise<{ ok: true } | { ok: false; key: string }> } = {}) {
  const game: Opt[] = [
    { category: 'head', slot: 1, name: 'skin_color', index: 0 },
    { category: 'head', slot: 2, name: 'hairstyle', index: 2 },
    { category: 'body', slot: 0, name: 'tattoo', index: 3 },
    // An internal variant: in the game, not in the table.
    { category: 'head', slot: 9, name: 'internal_variant', index: 7 },
  ];
  const sets: Opt[] = [];
  const options: OptionsPort = {
    isReady: () => true,
    read: () => game.map((o) => ({ ...o })),
    apply: (saved) => {
      let applied = 0;
      for (const s of saved) {
        const o = game.find((g) => key(g) === key(s));
        if (o && o.index !== s.index) {
          o.index = s.index;
          applied++;
        }
      }
      return { applied };
    },
    set: (category, slot, index) => {
      const o = game.find((g) => g.category === category && g.slot === slot)!;
      o.index = index;
      sets.push({ ...o });
    },
    count: (category, slot) => COUNTS[`${category}:${slot}`],
  };
  let editorOpen = true;
  const closers: Array<() => void> = [];
  /** The editor closes (OnLeaveScenario): the deferred callbacks run. */
  const closeEditor = () => {
    editorOpen = false;
    for (const fn of closers.splice(0)) fn();
  };
  const editor: EditorLike & { confirm: ReturnType<typeof vi.fn>; leave: ReturnType<typeof vi.fn> } = {
    open: vi.fn(async () => 0),
    confirm: vi.fn(() => true),
    isOpen: () => editorOpen,
    leave: vi.fn(() => 'nothing to leave'),
    whenClosed: vi.fn((fn: () => void) => {
      if (!editorOpen) fn();
      else closers.push(fn);
    }),
    onReady: () => {},
  };
  const shows: string[] = [];
  const requests: string[] = [];
  const ui = { editorState: vi.fn(), error: vi.fn(), hide: vi.fn() };
  const server = {
    submitAppearance: vi.fn(over.submit ?? (async () => ({ ok: true as const }))),
    updateDraft: vi.fn(),
    setBodySex: vi.fn(async () => ({ ok: true as const })),
  };
  const session = createEditorSession({
    editor,
    options,
    ui,
    server,
    bodySex: {
      current: () => 'male' as const,
      editorOpen: () => true,
      transgenderAllowed: () => true,
      apply: () => ({ ok: true, after: 'female' as const, log: [] }),
      switchGender: async (desired: 'male' | 'female') => {
        requests.push(desired);
        return true;
      },
    },
    catalog: { options: [], defaults: { male: [], female: [] } },
    hideNativeUi: () => () => void shows.push('showUi'),
    wait: async () => {},
    random: Math.random,
    log: () => {},
  });
  const payload: EditorPayload = {
    locale: 'fr',
    sex: 'male',
    options: VIEWS.map((v) => ({ ...v, blockedValues: [...v.blockedValues] })) as never,
    start: [
      { category: 'head', slot: 1, name: 'skin_color', index: 0 },
      { category: 'head', slot: 2, name: 'hairstyle', index: 2 },
      { category: 'body', slot: 0, name: 'tattoo', index: 3 },
    ],
  };
  const lastState = () =>
    ui.editorState.mock.calls.at(-1)![0].options as {
      slot: number;
      category: string;
      index: number;
      count: number;
    }[];
  const indexOf = (k: string) => lastState().find((o) => key(o) === k)!.index;
  return { session, game, editor, ui, server, payload, sets, lastState, indexOf, shows, closeEditor, requests };
}

describe('editor session', () => {
  it('switches the body before the mirror opens when the chosen sex differs from it', async () => {
    const t = setup();
    t.editor.open = vi.fn(async () => {
      t.requests.push('open');
      return 0;
    });
    await t.session.open({ ...t.payload, sex: 'female' });
    expect(t.requests).toEqual(['female', 'open']);
  });

  it('asks for no switch when the body already has the chosen sex', async () => {
    const t = setup();
    await t.session.open(t.payload);
    expect(t.requests).toEqual([]);
    expect(t.editor.open).toHaveBeenCalled();
  });

  it('sends the table options with their index and count once ready', async () => {
    const t = setup();
    await t.session.open(t.payload);
    expect(t.ui.editorState.mock.calls.at(-1)![0].locale).toBe('fr');
    expect(t.lastState().map((o) => [key(o), o.index, o.count])).toEqual([
      ['head:1', 0, 4],
      ['head:2', 2, 5],
      ['body:0', 3, 4],
    ]);
  });

  it('change(+1) skips the blocked values and wraps around the count', async () => {
    const t = setup();
    await t.session.open(t.payload);
    // skin_color: 0 -> (1 blocked) -> 2 -> 3 -> wraps to 0
    t.session.change({ category: 'head', slot: 1, delta: 1 });
    expect(t.indexOf('head:1')).toBe(2);
    t.session.change({ category: 'head', slot: 1, delta: 1 });
    expect(t.indexOf('head:1')).toBe(3);
    t.session.change({ category: 'head', slot: 1, delta: 1 });
    expect(t.indexOf('head:1')).toBe(0);
    // and backwards: 0 -> wraps to 3 -> 2 -> (1 blocked) -> 0
    t.session.change({ category: 'head', slot: 1, delta: -1 });
    expect(t.indexOf('head:1')).toBe(3);
    t.session.change({ category: 'head', slot: 1, delta: -1 });
    t.session.change({ category: 'head', slot: 1, delta: -1 });
    expect(t.indexOf('head:1')).toBe(0);
  });

  it('change does nothing when every other value is blocked', async () => {
    const t = setup();
    await t.session.open(t.payload);
    // tattoo: 0, 1, 2 blocked, current 3
    t.session.change({ category: 'body', slot: 0, delta: 1 });
    expect(t.indexOf('body:0')).toBe(3);
    expect(t.sets).toHaveLength(0);
  });

  it('random only draws permitted values', async () => {
    const t = setup();
    await t.session.open(t.payload);
    for (let i = 0; i < 200; i++) {
      t.session.random();
      const state = t.lastState();
      expect(state.find((o) => key(o) === 'head:1')!.index).not.toBe(1);
      expect(state.find((o) => key(o) === 'body:0')!.index).toBe(3);
      for (const o of state) expect(o.index).toBeLessThan(o.count);
    }
  });

  it('reset goes back to the start values', async () => {
    const t = setup();
    await t.session.open(t.payload);
    t.session.change({ category: 'head', slot: 2, delta: 1 });
    t.session.change({ category: 'head', slot: 1, delta: 1 });
    t.session.reset();
    expect(t.lastState().map((o) => o.index)).toEqual([0, 2, 3]);
  });

  it('validate sends only the table options, and confirms only after { ok: true }', async () => {
    let answer!: (r: { ok: true }) => void;
    const t = setup({ submit: () => new Promise((resolve) => (answer = resolve)) });
    await t.session.open(t.payload);
    const done = t.session.validate();
    expect(t.server.submitAppearance).toHaveBeenCalledTimes(1);
    const sent = (t.server.submitAppearance.mock.calls as unknown as [{ options: Opt[] }][])[0]![0];
    expect(sent.options.map(key)).toEqual(['head:1', 'head:2', 'body:0']);
    expect(sent.options.some((o: Opt) => o.name === 'internal_variant')).toBe(false);
    expect(t.editor.confirm).not.toHaveBeenCalled();
    answer({ ok: true });
    await done;
    expect(t.editor.confirm).toHaveBeenCalledTimes(1);
  });

  it('on a refusal, validate does not confirm and sends the error', async () => {
    const t = setup({ submit: async () => ({ ok: false, key: 'appearance.error_forbidden' }) });
    await t.session.open(t.payload);
    await t.session.validate();
    expect(t.editor.confirm).not.toHaveBeenCalled();
    expect(t.ui.error).toHaveBeenCalledWith({ key: 'appearance.error_forbidden' });
  });

  it('the draft lists the table options with the modified value', async () => {
    const t = setup();
    await t.session.open(t.payload);
    t.session.change({ category: 'head', slot: 2, delta: 1 });
    const draft = t.server.updateDraft.mock.calls.at(-1)![0] as Opt[];
    expect(draft.find((o) => key(o) === 'head:2')).toMatchObject({ name: 'hairstyle', index: 3 });
    expect(draft.map(key)).toEqual(['head:1', 'head:2', 'body:0']);
  });

  it('applies the draft instead of the start values when there is one', async () => {
    const t = setup();
    await t.session.open({
      ...t.payload,
      draft: [{ category: 'head', slot: 2, name: 'hairstyle', index: 4 }],
    });
    expect(t.indexOf('head:2')).toBe(4);
  });

  it('reports an editor that does not open in 10 s', async () => {
    const t = setup();
    t.editor.open = vi.fn(() => new Promise<number>(() => {}));
    vi.useFakeTimers();
    try {
      const opening = t.session.open(t.payload);
      await vi.advanceTimersByTimeAsync(10_001);
      await opening;
    } finally {
      vi.useRealTimers();
    }
    expect(t.ui.error).toHaveBeenCalledWith({ key: 'appearance.error_editor_timeout' });
  });

  it('reports a missing menu controller as a reconnect error', async () => {
    const t = setup();
    t.editor.open = vi.fn(async () => {
      throw new Error('The in-game menu controller is not available yet');
    });
    await t.session.open(t.payload);
    expect(t.ui.error).toHaveBeenCalledWith({ key: 'appearance.error_reconnect' });
  });

  it('close leaves the editor by force when confirm cannot close it (no editor menu)', async () => {
    const t = setup();
    t.editor.confirm.mockReturnValue(false);
    await t.session.open(t.payload);
    t.session.close();
    expect(t.editor.leave).toHaveBeenCalledTimes(1);
    expect(t.ui.hide).toHaveBeenCalled();
  });

  it('close gives the native interface back before the confirm, once', async () => {
    const t = setup();
    t.editor.confirm.mockImplementation(() => {
      t.shows.push('confirm');
      return true;
    });
    await t.session.open(t.payload);
    t.session.close();
    expect(t.shows).toEqual(['showUi', 'confirm']);
    t.closeEditor();
    expect(t.shows).toEqual(['showUi', 'confirm']); // the fallback is idempotent
  });

  it('validate gives the native interface back before the confirm, once', async () => {
    const t = setup();
    t.editor.confirm.mockImplementation(() => {
      t.shows.push('confirm');
      return true;
    });
    await t.session.open(t.payload);
    await t.session.validate();
    expect(t.shows).toEqual(['showUi', 'confirm']);
    t.closeEditor();
    expect(t.shows).toEqual(['showUi', 'confirm']);
  });

  it('a refused validate keeps the native interface hidden', async () => {
    const t = setup({ submit: async () => ({ ok: false as const, key: 'appearance.error_reconnect' }) });
    await t.session.open(t.payload);
    await t.session.validate();
    expect(t.shows).toEqual([]);
  });

  it('close does not force a leave after a confirm that worked', async () => {
    const t = setup();
    await t.session.open(t.payload);
    t.session.close();
    expect(t.editor.confirm).toHaveBeenCalled();
    expect(t.editor.leave).not.toHaveBeenCalled();
  });
});
