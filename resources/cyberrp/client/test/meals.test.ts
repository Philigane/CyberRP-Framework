import { consumableKind } from '../../shared/consumables';
import { afterEach, expect, it, vi } from 'vitest';
import { createMeals, mealKind, mealBlocked } from '../src/meals';
import { createUpperBody } from '../src/upper-body';

function setup(enabled = true) {
  const interaction = vi.fn();
  vi.useFakeTimers();
  const actors = [{}, {}];
  const props = actors.map(() => ({ hold: vi.fn(), drop: vi.fn() }));
  const feature = vi.fn(), relay = vi.fn(async () => true);
  const upper = createUpperBody({ wrapper: vi.fn(), duration: () => 1, feature });
  const blocked = vi.fn(() => false);
  const meals = createMeals({ enabled: () => enabled, interaction, upper, localId: () => 0, actor: id => actors[id],
    props: id => props[id]!, blocked, relay, log: vi.fn() });
  return { interaction, meals, feature, relay, blocked, actors, local: props[0]!, remote: props[1]! };
}
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

it.each([
  ['Items.FoodBurger', 'eat'], ['Items.GoodQualityFood1', 'eat'], ['Items.LowQualityDrink1', 'drink'],
  ['Items.GoodQualityAlcohol1', 'drink'], ['Items.Alcohol1', 'drink'], ['Items.Drink1', 'drink'],
  ['Items.HealthBooster', undefined], ['cyberrp:cigarette', undefined], ['UnknownFood', undefined],
])('uses the catalogue for %s', (id, kind) => expect(mealKind(id!)).toBe(kind));

it('holds the burger immediately and cleans up at clip end', async () => {
  const { meals, local, relay, feature, actors } = setup();
  await meals.animate('Items.FoodBurger');
  expect(local.hold).toHaveBeenCalledWith('Items.crowd_burger_half_large', 'AttachmentSlots.WeaponRight');
  expect(relay).toHaveBeenCalledWith('eat');
  vi.advanceTimersByTime(200);
  expect(feature).toHaveBeenLastCalledWith(actors[0], 1, 2, 'cyberrp_body');
  vi.advanceTimersByTime(3667);
  expect(local.drop).toHaveBeenCalledOnce();
  expect(feature).toHaveBeenLastCalledWith(actors[0], 0, 2, 'cyberrp_body');
});
it('replaces rapid uses and cancels pending bottle attachments', async () => {
  const { meals, local, feature, actors } = setup();
  await meals.animate('Items.Drink1');
  vi.advanceTimersByTime(499);
  expect(local.hold).not.toHaveBeenCalled();
  await meals.animate('Items.FoodBurger');
  vi.advanceTimersByTime(200);
  expect(feature).toHaveBeenLastCalledWith(actors[0], 1, 0, 'cyberrp_body');
  await meals.animate('Items.Drink1');
  expect(local.drop).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(500);
  expect(local.hold).toHaveBeenCalledTimes(2);
  expect(local.hold).toHaveBeenLastCalledWith('Items.crowd_bottle_e_beer', 'AttachmentSlots.WeaponLeft');
  vi.advanceTimersByTime(6467);
  expect(local.drop).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
});
it.each(['vehicle', 'emote', 'smoking', 'dead'])('plays effects only for %s or unrelated uses', async reason => {
  const { meals, feature, blocked, relay } = setup();
  await meals.animate('Items.FirstAidWhiffV0');
  blocked.mockReturnValue(mealBlocked({
    vehicle: false, emote: false, smoking: false, dead: false, [reason]: true,
  }));
  await meals.animate('Items.FoodBurger');
  expect(feature).not.toHaveBeenCalled();
  expect(relay).not.toHaveBeenCalled();
});
it('plays only on the remote puppet, ignores stale updates and cleans up on stream out', async () => {
  const { meals, feature, actors, remote, local, relay } = setup();
  await meals.update({ playerId: 1, kind: 'drink', startedAt: 12 });
  await meals.update({ playerId: 1, kind: 'eat', startedAt: 11 });
  vi.advanceTimersByTime(500);
  expect(feature).toHaveBeenLastCalledWith(actors[1], 1, 3, 'cyberrp_body');
  expect(remote.hold).toHaveBeenCalledWith('Items.crowd_bottle_e_beer', 'AttachmentSlots.WeaponLeft');
  expect(local.hold).not.toHaveBeenCalled();
  expect(relay).not.toHaveBeenCalled();
  meals.streamOut(1);
  expect(remote.drop).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('reports one local meal only, even when a remote meal overlaps', async () => {
  const { meals, interaction } = setup();
  await meals.animate('Items.FoodBurger');
  await meals.update({ playerId: 1, kind: 'drink', startedAt: 12 });
  vi.advanceTimersByTime(6000);
  meals.clear();
  expect(interaction.mock.calls).toEqual([[true], [false]]);
});
it('skips props, animation and relay when disabled', async () => {
  const { meals, interaction, feature, relay, local } = setup(false);
  await meals.animate('Items.FoodBurger');
  for (const spy of [interaction, feature, relay, local.hold]) expect(spy).not.toHaveBeenCalled();
});

it('shares the catalogue classification with the server',()=>{
 for(const item of ['Items.Drink1','Items.GoodQualityDrink1','Items.Alcohol1'])expect(consumableKind(item)).toBe('drink');
 expect(consumableKind('Items.FoodBurger')).toBe('eat');
 for(const item of ['Items.HealthBooster','cyberrp:cigarette'])expect(consumableKind(item)).toBeUndefined();
});
