import type { CreationStepDef } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createAppearanceExtension } from '../src/appearance-extension';
import { createAppearanceStep } from '../src/appearance-step';
import { createOutfitStep } from '../src/outfit-step';
import { createAppearanceHandlers } from '../src/rpc/handlers';
import { CreationSessions } from '../src/sessions';
import { config, hair, makeFakeDb, makeView, skin, tattoo } from './fixtures';
import { makeHarness, validIdentity } from './support/harness';

const MP = 7;
const ACCOUNT = 1;
const CHARACTER = 101; // what the harness's insertCharacter returns

/** Stand-in for the origin step of cyberrp-origins: same id, order, data and table. */
const originStep: CreationStepDef = {
  id: 'origin',
  order: 20,
  title: 'origins.step_title',
  schema: z.strictObject({ originId: z.string() }),
  draftSchema: z.object({ originId: z.string() }).partial(),
  start: () => {},
  persist: async (id, data, tx) => {
    await tx.execute('INSERT INTO character_origins (character_id, origin_id) VALUES (?, ?)', [
      id,
      (data as { originId: string }).originId,
    ]);
  },
};

function setup() {
  const fake = makeFakeDb();
  fake.sexes.set(CHARACTER, 'male');
  const view = makeView();
  const sessions = new CreationSessions();
  const log = () => {};
  const handlers = createAppearanceHandlers({
    config,
    sessions,
    view,
  });
  const inventory = { seed: vi.fn(async (_id: number, _item: string, _n: number, _opts: unknown, tx: unknown) => {
    expect(tx).toBe(fake);
    return { ok: true as const };
  }) };
  const harness = makeHarness({
    db: fake,
    extraSteps: [
      originStep,
      createAppearanceStep({ config, view, sessions, log }) as never,
      createOutfitStep({ config, view, sessions, log, inventory }) as never,
    ],
  });
  // `session.complete` and `back` move the flow without awaiting: wait for the
  // step, then for its `start`, which runs after the draft is written
  const at = async (step: string) => {
    await vi.waitFor(() => expect(harness.flow.stateOf(MP)?.stepId).toBe(step));
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { ...harness, db: fake, view, handlers, at, inventory };
}

describe('creation with the appearance steps', () => {
  it('a complete creation writes the body and seeds the outfit through core inventory', async () => {
    const { db, flow, handlers, at, onFinished, inventory } = setup();
    await flow.begin(MP, ACCOUNT);
    await flow.complete(MP, 'identity', validIdentity);
    await flow.complete(MP, 'origin', { originId: 'ncpd' });
    await at('appearance');
    expect(handlers.submitAppearance(MP, { options: [skin, hair], look: ['a'] })).toEqual({
      ok: true,
    });
    await at('outfit');
    expect(handlers.submitOutfit(MP, { garments: ['Items.Cap', 'Items.Boots'] })).toEqual({
      ok: true,
    });
    await at('description');
    await flow.complete(MP, 'description', { description: 'Hello' });

    expect(onFinished).toHaveBeenCalledWith(MP, CHARACTER);
    expect(db.origins.get(CHARACTER)).toBe('ncpd');
    expect(db.appearance.get(CHARACTER)).toEqual({
      sex: 'male',
      options: JSON.stringify([skin, hair]),
      look: '["a"]',
    });
    expect(inventory.seed.mock.calls).toEqual([
      [CHARACTER, 'Items.Cap', 1, { worn: true }, db],
      [CHARACTER, 'Items.Boots', 1, { worn: true }, db],
    ]);
    expect(db.garments.size).toBe(0);
    // what the extension loads once the character is in play
    expect(await createAppearanceExtension().load(CHARACTER, db)).toMatchObject({
      sex: 'male',
      options: [skin, hair],
    });
  });

  it('changing origin back on the origin step removes the tattoo on reopening', async () => {
    const { flow, handlers, view, at } = setup();
    await flow.begin(MP, ACCOUNT);
    await flow.complete(MP, 'identity', validIdentity);
    await flow.complete(MP, 'origin', { originId: 'tyger_claws' });
    await at('appearance');
    expect(handlers.submitAppearance(MP, { options: [skin, tattoo], look: null })).toEqual({
      ok: true,
    });
    await at('outfit');

    await flow.back(MP);
    await at('appearance');
    await flow.back(MP);
    await at('origin');
    await flow.complete(MP, 'origin', { originId: 'ncpd' });
    await at('appearance');

    const last = view.openEditor.mock.calls.at(-1)![1];
    expect(last.start).toEqual([skin]);
    expect(last.options.map((o: { name: string }) => o.name)).not.toContain('body_tattoo');
    // and the client cannot slip it back in through the handler either
    expect(handlers.submitAppearance(MP, { options: [skin, tattoo], look: null })).toEqual({
      ok: false,
      key: 'appearance.error_forbidden',
    });
  });

  it('a client that still sends the tattoo makes persist fail and nothing is written', async () => {
    const { db, flow, at, onFinished, errors, handlers } = setup();
    await flow.begin(MP, ACCOUNT);
    await flow.complete(MP, 'identity', validIdentity);
    await flow.complete(MP, 'origin', { originId: 'ncpd' });
    await at('appearance');
    // bypasses the submit handler, straight to the flow with schema-valid data
    expect(
      await flow.complete(MP, 'appearance', {
        options: [skin, tattoo],
        look: null,
        sex: 'male',
        originId: 'ncpd',
      }),
    ).toEqual({ ok: true });
    await at('outfit');
    expect(handlers.submitOutfit(MP, { garments: ['Items.Cap'] })).toEqual({ ok: true });
    await at('description');
    await flow.complete(MP, 'description', { description: '' });

    expect(onFinished).not.toHaveBeenCalled();
    expect(errors.at(-1)?.key).toBe('creation.failed');
    expect(db.origins.size).toBe(0);
    expect(db.appearance.size).toBe(0);
    expect(db.garments.size).toBe(0);
  });
});
