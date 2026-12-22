import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { interactions, type PlaceKind } from '../../shared/interactions';

it('provides namespaced workspots and seated smoke/exit targets', () => {
  expect(Object.keys(interactions.places).sort()).toEqual(['bench', 'couch', 'rail', 'wall']);
  for (const kind of Object.keys(interactions.places) as PlaceKind[]) {
    expect(interactions.places[kind].workspot).toBe(`cyberrp\\interactions\\${kind}.workspot`);
  }
  for (const kind of ['bench', 'couch'] as const) {
    expect(interactions.places[kind]).toMatchObject({ smokeTag: 'smoke', exitTag: 'exit' });
  }
});

it('preserves the validated consumable timing and hand slots', () => {
  expect(interactions.consumables.eat).toMatchObject({
    workspot: 'cyberrp\\interactions\\eat.workspot', slot: 'AttachmentSlots.WeaponRight',
    propDelayMs: 500, jump: { tag: 'bite', atMs: 2000 },
  });
  expect(interactions.consumables.drink).toMatchObject({
    workspot: 'cyberrp\\interactions\\drink.workspot', slot: 'AttachmentSlots.WeaponLeft', propDelayMs: 500,
  });
  expect(interactions.consumables.drink.jump).toBeUndefined();
});

it('registers the generated archive', () => {
  expect(readFileSync(new URL('../../resource.toml', import.meta.url), 'utf8'))
    .toContain('./interactions/cyberrp_interactions.archive');
});
