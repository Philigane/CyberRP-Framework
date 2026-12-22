import { describe, it, expect, vi } from 'vitest';
import { createClinicSession } from '../src/clinic-session';
import { regions } from '../src/game/clinic-puppet';
import { createVisualCatalog, visualParts } from '../src/game/puppet-catalog';
import type { EditorPayload } from '../src/editor-session';

const view = {
  category: 'head' as const,
  slot: 178,
  name: 'nose',
  group: 'face',
  label: { fr: 'Nez', en: 'Nose' },
  blockedValues: [2],
};
const payload: EditorPayload = {
  locale: 'fr',
  sex: 'male',
  options: [view],
  start: [{ ...view, index: 0 }],
};
function fixture() {
  const puppet = {
    open: vi.fn(async () => {}),
    close: vi.fn(),
    camera: vi.fn(),
    changeEyeMaterial: vi.fn(() => true),
    setRegion: vi.fn(),
    materials: () => new Map(),
    weights: () => [
      { region: 'nose', target: regions('male').nose![1]!, weight: 1 },
    ],
  };
  const ui = { editorState: vi.fn(), hide: vi.fn(), error: vi.fn() };
  const server = {
    back: vi.fn(async () => {}),
    submitAppearance: vi.fn(async () => ({ ok: true as const })),
    setBodySex: vi.fn(async () => ({ ok: true as const })),
    updateDraft: vi.fn(),
  };
  return {
    puppet,
    ui,
    server,
    session: createClinicSession(puppet, { server, ui, log: vi.fn() }),
  };
}
describe('clinic character creation', () => {
  it('keeps beard, piercing and lipstick sub-options inactive when their parent is off', () => {
    const catalog = createVisualCatalog('male');
    const defaults = new Map([
      ['beard', 0], ['beard6', 0], ['beard_color6_1', 0],
      ['piercings', 0], ['piercings_07', 0],
      ['makeupLips_type', 0], ['makeupLips', 0], ['makeupLips_03', 0],
    ]);
    for (const [child, root] of [
      ['beard6', 'beard'], ['beard_color6_1', 'beard'],
      ['piercings_07', 'piercings'], ['makeupLips', 'makeupLips_type'],
      ['makeupLips_03', 'makeupLips_type'],
    ] as const) {
      expect(catalog.variantParent(child)).toBe(root);
      expect(catalog.variantActive(child, defaults)).toBe(false);
    }
    expect(catalog.variantActive('piercings_07', new Map([['piercings', 7]]))).toBe(true);
  });
  it('requests the previous creation step from an open editor', async () => {
    const { session, server } = fixture();
    await session.back();
    expect(server.back).not.toHaveBeenCalled();
    await session.open(payload);
    await session.back();
    expect(server.back).toHaveBeenCalledOnce();
  });

  it.each(['male', 'female'] as const)(
    'uses the selected skin tone for tattoo materials on the %s puppet',
    (sex) => {
      const catalog = createVisualCatalog(sex);
      const pale = new Map([['skin_color', 0], ['body_tattoo_01', 4]]);
      const senna = new Map([['skin_color', 4], ['body_tattoo_01', 0]]);
      expect(
        catalog.resolve('body_tattoo', 1, pale)?.map((id) => visualParts[id]![2]),
      ).toContain('01_ca_pale');
      expect(
        catalog.resolve('body_tattoo', 1, senna)?.map((id) => visualParts[id]![2]),
      ).toContain('03_ca_senna');
    },
  );

  it('shows the tattoo pattern while omitting its skin tone slider', async () => {
    const { session, ui } = fixture();
    const tattoo = { ...view, name: 'body_tattoo', blockedValues: [] };
    const tone = { ...tattoo, name: 'body_tattoo_01', slot: tattoo.slot + 1 };
    await session.open({
      ...payload,
      options: [tattoo, tone],
      draft: [{ ...tattoo, index: 1 }, { ...tone, index: 4 }],
    });
    expect(ui.editorState.mock.lastCall?.[0].options).toMatchObject([
      { name: 'body_tattoo', index: 1 },
    ]);
  });

  it('keeps implant and body tattoo selectors visible with out-of-range draft values', async () => {
    const { session, puppet, ui } = fixture();
    const implant = {
      ...view,
      name: 'cyberware',
      slot: 253,
      blockedValues: [],
    };
    const tattoo = {
      ...view,
      category: 'body' as const,
      name: 'body_tattoo',
      slot: 5,
      blockedValues: [],
    };
    await session.open({
      ...payload,
      options: [implant, tattoo],
      start: [],
      draft: [
        { ...implant, index: 999 },
        { ...tattoo, index: 999 },
      ],
    });
    expect(puppet.open).toHaveBeenCalledWith(
      'male',
      new Map([
        ['cyberware', 0],
        ['body_tattoo', 0],
      ]),
      new Map(),
    );
    expect(ui.editorState.mock.lastCall?.[0].options).toMatchObject([
      { name: 'cyberware', index: 0 },
      { name: 'body_tattoo', index: 0 },
    ]);
  });
  it('restores the draft face, skips a blocked nose, and saves its native index', async () => {
    const { session, puppet, server } = fixture();
    await session.open({ ...payload, draft: [{ ...view, index: 1 }] });
    expect(puppet.setRegion).not.toHaveBeenCalled();
    session.change({ ...view, delta: 1 });
    expect(puppet.setRegion).toHaveBeenCalledWith(
      'nose',
      regions('male').nose![3],
    );
    await session.validate();
    expect(server.submitAppearance).toHaveBeenCalledWith({
      look: null,
      options: [{ category: 'head', slot: 178, name: 'nose', index: 3 }],
    });
  });
  it('restores a confirmed selection when returning from clothing', async () => {
    const { session, puppet } = fixture();
    await session.open({ ...payload, completedAppearance: true });
    expect(puppet.setRegion).toHaveBeenCalledWith('nose', 'None');
  });
  it('changes eye color without respawning the puppet', async () => {
    const { session, puppet, server } = fixture();
    const eyes = { ...view, slot: 161, name: 'eyes_color', blockedValues: [] };
    await session.open({ ...payload, options: [eyes], start: [] });
    session.change({ ...eyes, delta: 1 });
    expect(puppet.changeEyeMaterial).toHaveBeenCalledWith(
      'male',
      'eyes_color',
      1,
    );
    expect(puppet.open).toHaveBeenCalledTimes(1);
    expect(server.updateDraft).toHaveBeenCalledWith([
      { category: 'head', slot: 161, name: 'eyes_color', index: 1 },
    ]);
  });
  it('saves a hairstyle only after the replacement puppet is assembled', async () => {
    const { session, puppet, server } = fixture();
    const hair = { ...view, slot: 39, name: 'hairstyle', blockedValues: [] };
    await session.open({ ...payload, options: [hair], start: [] });
    let finish = () => {};
    puppet.open.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    session.change({ ...hair, delta: 1 });
    expect(puppet.open).toHaveBeenLastCalledWith(
      'male',
      new Map([['hairstyle', 1]]),
      new Map(),
    );
    expect(server.updateDraft).not.toHaveBeenCalled();
    finish();
    await Promise.resolve();
    expect(server.updateDraft).toHaveBeenCalledWith([
      { category: 'head', slot: 39, name: 'hairstyle', index: 1 },
    ]);
  });

  it('starts a fresh draft at the first value and shows only the selected scar variant', async () => {
    const { session, puppet, ui } = fixture();
    const scars = {
      ...view,
      category: 'body' as const,
      slot: 14,
      name: 'body_scars',
      blockedValues: [],
    };
    const variant = { ...scars, slot: 17, name: 'body_scars_02' };
    await session.open({ ...payload, options: [scars, variant], start: [] });
    expect(puppet.open).toHaveBeenCalledWith(
      'male',
      new Map([
        ['body_scars', 0],
        ['body_scars_02', 0],
      ]),
      new Map(),
    );
    expect(
      ui.editorState.mock.lastCall?.[0].options.map(
        (row: { name: string }) => row.name,
      ),
    ).toEqual(['body_scars']);
    session.change({ ...scars, delta: 1 });
    await Promise.resolve();
    session.change({ ...scars, delta: 1 });
    await Promise.resolve();
    expect(
      ui.editorState.mock.lastCall?.[0].options.map(
        (row: { name: string }) => row.name,
      ),
    ).toEqual(['body_scars', 'body_scars_02']);
  });

  it('reapplies default geometry and morphs when resetting a resumed draft', async () => {
    const { session, puppet, server } = fixture();
    const hair = { ...view, slot: 39, name: 'hairstyle', blockedValues: [] };
    await session.open({
      ...payload,
      options: [hair, view],
      draft: [
        { ...hair, index: 3 },
        { ...view, index: 1 },
      ],
    });
    await session.reset();
    expect(puppet.open).toHaveBeenLastCalledWith(
      'male',
      new Map([
        ['hairstyle', 0],
        ['nose', 0],
      ]),
      new Map([['nose', 'None']]),
    );
    expect(server.updateDraft).toHaveBeenLastCalledWith([
      { category: 'head', slot: 39, name: 'hairstyle', index: 0 },
      { category: 'head', slot: 178, name: 'nose', index: 0 },
    ]);
  });

  it('a late spawn cannot reopen the interface after leaving the step', async () => {
    const { session, puppet, ui } = fixture();
    let finish = () => {};
    puppet.open.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const pending = session.open(payload);
    session.close();
    finish();
    await pending;
    expect(ui.editorState).toHaveBeenCalledTimes(1);
    expect(ui.hide).toHaveBeenCalled();
  });
});
