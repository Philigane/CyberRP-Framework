import { describe, expect, it, vi } from 'vitest';
import { createOutfitStep } from '../src/outfit-step';
import { createAppearanceHandlers } from '../src/rpc/handlers';
import { CreationSessions } from '../src/sessions';
import { config, makeFakeDb, makeSession, makeView, skin } from './fixtures';

function setup() {
  const view = makeView();
  const sessions = new CreationSessions();
  const log = vi.fn();
  const inventory = { seed: vi.fn<import('@cyberrp/sdk/types').CyberRPServerApi['inventory']['seed']>(async () => ({ ok: true as const })) };
  const step = createOutfitStep({ config, view, sessions, log, inventory });
  const handlers = createAppearanceHandlers({
    config,
    sessions,
    view,
  });
  return { view, sessions, log, step, handlers, inventory };
}

describe('outfit step', () => {
  it('has the id, order and title of the brief', () => {
    const { step } = setup();
    expect([step.id, step.order, step.title]).toEqual(['outfit', 40, 'appearance.outfit_title']);
  });

  it('start opens the wardrobe of the origin with its default outfit selected', () => {
    const { step, view } = setup();
    step.start(makeSession());
    expect(view.openWardrobe).toHaveBeenCalledWith(7, {
      locale: 'fr',
      garments: [
        { record: 'Items.Cap', area: 'head' },
        { record: 'Items.Jacket', area: 'outer_chest', image: 'jacket.png' },
        { record: 'Items.Coat', area: 'outer_chest' },
        { record: 'Items.Boots', area: 'feet' },
      ],
      selected: ['Items.Jacket', 'Items.Boots'],
    });
  });

  it('start after a step back shows the completed garments, filtered by the origin', () => {
    const { step, view } = setup();
    step.start(
      makeSession({
        origin: { originId: 'ncpd' },
        outfit: {
          garments: ['Items.Kimono', 'Items.Cap', 'Items.Jacket', 'Items.Coat'],
          originId: 'tyger_claws',
        },
      }),
    );
    // the kimono is not an ncpd garment, the coat shares the jacket's area
    expect(view.openWardrobe.mock.calls[0]![1].selected).toEqual(['Items.Cap', 'Items.Jacket']);
  });

  it('start takes a draft when nothing was completed', () => {
    const { step, view } = setup();
    step.start(makeSession(), { garments: ['Items.Cap', 'Items.Unknown'] });
    expect(view.openWardrobe.mock.calls[0]![1].selected).toEqual(['Items.Cap']);
  });

  it('sends the confirmed body and optional fitting location when resuming the wardrobe', () => {
    const { sessions, view, log, inventory } = setup();
    const location = { x: 1, y: 2, z: 3, yaw: 45 };
    const step = createOutfitStep({ config: { ...config, outfitLocation: location }, view, sessions, log, inventory });
    step.start(makeSession({
      origin: { originId: 'ncpd' },
      appearance: { sex: 'female', options: [skin], look: null, originId: 'ncpd' },
    }));
    expect(view.openWardrobe).toHaveBeenCalledWith(7, expect.objectContaining({
      appearance: { sex: 'female', options: [skin] },
      location,
    }));
  });

  it('keeps the preview scene when the player returns to Appearance', () => {
    const { step, view, handlers } = setup();
    const session = makeSession();
    session.back.mockImplementation(() => step.stop?.(session));
    step.start(session);
    handlers.back(7);
    expect(view.closeWardrobe).toHaveBeenCalledWith(7, { keep: [], keepPuppet: true });
  });

  it('start without a origin logs and goes back', () => {
    const { step, view, log } = setup();
    const session = makeSession({ identity: { sex: 'male' } });
    step.start(session);
    expect(session.back).toHaveBeenCalled();
    expect(view.openWardrobe).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
  });

  it('submitOutfit valid answers ok, completes, then closes the wardrobe keeping the garments', () => {
    const { step, view, handlers } = setup();
    const session = makeSession();
    const order: string[] = [];
    session.complete.mockImplementation(() => order.push('complete'));
    view.closeWardrobe.mockImplementation(() => order.push('close'));
    step.start(session);
    expect(handlers.submitOutfit(7, { garments: ['Items.Cap', 'Items.Boots'] })).toEqual({
      ok: true,
    });
    expect(session.complete).toHaveBeenCalledWith({
      garments: ['Items.Cap', 'Items.Boots'],
      originId: 'ncpd',
    });
    expect(view.closeWardrobe).toHaveBeenCalledWith(7, { keep: ['Items.Cap', 'Items.Boots'], enteringWorld: true });
    expect(order).toEqual(['complete', 'close']);
  });

  it('the wardrobe is closed once even when the flow stops the step on complete', () => {
    const { step, view, handlers } = setup();
    const session = makeSession();
    // the real flow stops the step from inside complete()
    session.complete.mockImplementation(() => step.stop?.(session));
    step.start(session);
    handlers.submitOutfit(7, { garments: ['Items.Cap'] });
    expect(view.closeWardrobe).toHaveBeenCalledTimes(1);
    expect(view.closeWardrobe).toHaveBeenCalledWith(7, { keep: ['Items.Cap'], enteringWorld: true });
  });

  it('leaving the step without validating keeps nothing', () => {
    const { step, view } = setup();
    const session = makeSession();
    step.start(session);
    step.stop?.(session);
    expect(view.closeWardrobe).toHaveBeenCalledWith(7, { keep: [] });
  });

  it('a forbidden garment is refused without completing', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    expect(handlers.submitOutfit(7, { garments: ['Items.Kimono'] })).toEqual({
      ok: false,
      key: 'appearance.error_unknown_garment',
    });
    expect(handlers.submitOutfit(7, { garments: ['Items.Jacket', 'Items.Coat'] })).toEqual({
      ok: false,
      key: 'appearance.error_garment_slot',
    });
    expect(session.complete).not.toHaveBeenCalled();
  });

  it('snapshot returns the last draft and updateDraft relays it', () => {
    const { step, handlers } = setup();
    const session = makeSession();
    step.start(session);
    handlers.updateDraft(7, { garments: ['Items.Cap'] });
    expect(step.snapshot?.(session)).toEqual({ garments: ['Items.Cap'] });
    expect(session.updateDraft).toHaveBeenCalledWith({ garments: ['Items.Cap'] });
  });

  it('outfit persist seeds worn items in the creation transaction', async () => {
    const { step, inventory } = setup();
    const db = makeFakeDb();
    db.origins.set(5, 'ncpd');
    await step.persist?.(5, { garments: ['Items.Cap', 'Items.Boots'], originId: 'ncpd' }, db);
    expect(inventory.seed.mock.calls).toEqual([
      [5, 'Items.Cap', 1, { worn: true }, db],
      [5, 'Items.Boots', 1, { worn: true }, db],
    ]);
    inventory.seed.mockClear();
    await expect(
      step.persist?.(5, { garments: ['Items.Kimono'], originId: 'ncpd' }, db),
    ).rejects.toThrow(/outfit refused/);
    expect(inventory.seed).not.toHaveBeenCalled();
  });
});

it('outfit persist throws when a seed fails', async () => {
  const db = makeFakeDb();
  db.origins.set(5, 'ncpd');
  const inventory = { seed: vi.fn(async () => ({ ok: false as const, reason: 'weight' })) };
  const step = createOutfitStep({ config, view: makeView(), sessions: new CreationSessions(), log: vi.fn(), inventory });
  await expect(step.persist?.(5, { garments: ['Items.Cap'], originId: 'ncpd' }, db)).rejects.toThrow(/seed refused.*weight/);
});
