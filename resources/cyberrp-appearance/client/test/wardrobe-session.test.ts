import { describe, expect, it, vi } from 'vitest';
import { createWardrobeSession } from '../src/wardrobe-session';
import type { WardrobePayload } from '../src/rpc/router';

const payload: WardrobePayload = {
  locale: 'fr',
  garments: [
    { record: 'Items.A', area: 'head' },
    { record: 'Items.B', area: 'head' },
    { record: 'Items.C', area: 'legs' },
    { record: 'Items.D', area: 'outfit' },
  ],
  selected: ['Items.A', 'Items.C'],
};

function setup() {
  const ui = { wardrobeState: vi.fn(), error: vi.fn(), hide: vi.fn() };
  const server = {
    submitOutfit: vi.fn(async () => ({ ok: true as const })),
    back: vi.fn(),
    updateDraft: vi.fn(),
  };
  const render = vi.fn(async (_payload: WardrobePayload, records: readonly string[]) => [...records]);
  const session = createWardrobeSession({
    render,
    ui,
    server,
    nameOf: (record) => record,
    wait: async () => {},
    log: vi.fn(),
  });
  return { session, render, ui, server };
}

describe('puppet wardrobe session', () => {
  it('uses outfit thumbnails for the confirmed body and preserves a configured image', async () => {
    const { session, ui } = setup();
    await session.open({
      ...payload,
      appearance: { sex: 'female', options: [] },
      garments: [
        ...payload.garments,
        { record: 'Items.Custom', area: 'face', image: './custom.webp' },
      ],
    });
    expect(ui.wardrobeState).toHaveBeenLastCalledWith(expect.objectContaining({
      garments: expect.arrayContaining([
        expect.objectContaining({ record: 'Items.A', image: './outfit-icons/female--Items.A.webp' }),
        expect.objectContaining({ record: 'Items.Custom', image: './custom.webp' }),
      ]),
    }));
  });

  it('renders initial selections and keeps a temporary trial separate from the draft', async () => {
    const { session, render, ui, server } = setup();
    await session.open(payload);
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.A', 'Items.C']);
    await session.tryOn('Items.B');
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.C', 'Items.B']);
    expect(ui.wardrobeState).toHaveBeenLastCalledWith(expect.objectContaining({
      selected: ['Items.A', 'Items.C'],
      equipped: ['Items.C', 'Items.B'],
    }));
    await session.tryOn(null);
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.A', 'Items.C']);
    expect(server.updateDraft).not.toHaveBeenCalled();
  });

  it('replaces and clears only the selected area before submitting', async () => {
    const { session, render, server } = setup();
    await session.open(payload);
    await session.choose({ area: 'head', record: 'Items.B' });
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.C', 'Items.B']);
    await session.choose({ area: 'legs', record: null });
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.B']);
    expect(server.updateDraft).toHaveBeenLastCalledWith(['Items.B']);
    await session.validateOutfit();
    expect(server.submitOutfit).toHaveBeenLastCalledWith({ garments: ['Items.B'] });
  });

  it('shows a full outfit without the layers beneath it and restores them on removal', async () => {
    const { session, render } = setup();
    await session.open(payload);
    await session.choose({ area: 'outfit', record: 'Items.D' });
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.D']);
    await session.choose({ area: 'outfit', record: null });
    expect(render).toHaveBeenLastCalledWith(payload, ['Items.A', 'Items.C']);
  });

  it('ignores an older render when a newer selection finishes first', async () => {
    const { session, render, ui } = setup();
    await session.open(payload);
    let finish!: (records: string[]) => void;
    render.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const old = session.tryOn('Items.B');
    await vi.waitFor(() => expect(render).toHaveBeenCalledTimes(2));
    await session.choose({ area: 'head', record: null });
    finish(['Items.B', 'Items.C']);
    await old;
    expect(ui.wardrobeState).toHaveBeenLastCalledWith(expect.objectContaining({ equipped: ['Items.C'] }));
  });

  it('keeps the page closed if its first render finishes after leaving', async () => {
    const { session, render, ui } = setup();
    let finish!: (records: string[]) => void;
    render.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const opening = session.open(payload);
    await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
    expect(ui.wardrobeState).toHaveBeenLastCalledWith(expect.objectContaining({ pending: true }));
    session.close();
    finish(['Items.A']);
    await opening;
    expect(ui.wardrobeState).toHaveBeenCalledOnce();
    expect(ui.hide).toHaveBeenCalledOnce();
  });
});
