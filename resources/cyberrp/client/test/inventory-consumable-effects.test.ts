import { describe, expect, it, vi } from 'vitest';
import { applyRecordEffects, describeHelper, nativeUse } from '../src/inventory/consumable-effects';
import { createChargeRefill } from '../src/inventory/charges';

const effect = (id: string | undefined) => ({ StatusEffect: () => (id === undefined ? undefined : { GetID: () => id }) });
const action = (name: string, effects: ReturnType<typeof effect>[]) => ({
  ActionName: () => name,
  GetCompletionEffectsCount: () => effects.length,
  GetCompletionEffectsItem: (i: number) => effects[i],
});
const fake = (actions: ReturnType<typeof action>[]) => {
  const applied: string[] = [];
  const game = {
    TweakDBInterface: { GetItemRecord: vi.fn(() => ({ GetObjectActionsCount: () => actions.length, GetObjectActionsItem: (i: number) => actions[i] })) },
    StatusEffectHelper: { ApplyStatusEffect: vi.fn((_t: unknown, id: string) => { applied.push(id); return true; }) },
  };
  return { game, applied, player: { who: 'V' } };
};

describe('apply the effects of a consumable record', () => {
  it('applies every completion effect of the Consume action to V', () => {
    const t = fake([action('Equip', [effect('BaseStatusEffect.Wrong')]),
      action('Consume', [effect('BaseStatusEffect.BlackLaceV0'), effect('BaseStatusEffect.Other')])]);
    expect(applyRecordEffects(t.game as never, t.player as never, 'Items.BlackLaceV1')).toEqual(['BaseStatusEffect.BlackLaceV0', 'BaseStatusEffect.Other']);
    expect(t.game.TweakDBInterface.GetItemRecord).toHaveBeenCalledWith('Items.BlackLaceV1');
    expect(t.game.StatusEffectHelper.ApplyStatusEffect).toHaveBeenCalledWith(t.player, 'BaseStatusEffect.BlackLaceV0');
  });
  it.each(['Eat', 'Drink', 'Use'])('accepts the %s action', (name) => {
    const t = fake([action(name, [effect('BaseStatusEffect.X')])]);
    expect(applyRecordEffects(t.game as never, t.player as never, 'Items.X')).toEqual(['BaseStatusEffect.X']);
  });
  it('skips effects without a status effect', () => {
    const t = fake([action('Consume', [effect(undefined), effect('BaseStatusEffect.Y')])]);
    expect(applyRecordEffects(t.game as never, t.player as never, 'Items.Y')).toEqual(['BaseStatusEffect.Y']);
  });
  it('throws when the record has no consume action or no effect', () => {
    const none = fake([action('Equip', [effect('BaseStatusEffect.Z')])]);
    expect(() => applyRecordEffects(none.game as never, none.player as never, 'Items.Z')).toThrow(/no consume action/);
    const empty = fake([action('Consume', [])]);
    expect(() => applyRecordEffects(empty.game as never, empty.player as never, 'Items.Z')).toThrow(/no effect/);
    expect(none.applied).toEqual([]);
  });
});

describe('helper property listing', () => {
  it('lists own and prototype property names', () => {
    class Base { inherited() { return 1; } }
    const helper = Object.assign(new Base(), { own: 1 });
    const text = describeHelper(helper);
    expect(text).toContain('own');
    expect(text).toContain('inherited');
  });
  it('handles a missing helper', () => { expect(describeHelper(undefined)).toBe('undefined'); });
});

describe('charge refill', () => {
  const setup = () => {
    const timers: { run: () => void; ms: number }[] = [];
    const refill = vi.fn();
    const log = vi.fn();
    return { timers, refill, log, charges: createChargeRefill({ refill, later: (run, ms) => { timers.push({ run, ms }); }, log }) };
  };
  it('refills the pool about 250 ms after the signal', () => {
    const t = setup();
    t.charges.schedule('heal');
    expect(t.refill).not.toHaveBeenCalled();
    expect(t.timers[0]!.ms).toBe(250);
    t.timers[0]!.run();
    expect(t.refill).toHaveBeenCalledWith('heal');
  });
  it('logs a failure once only', () => {
    const t = setup();
    t.refill.mockImplementation(() => { throw new Error('no pools'); });
    for (let i = 0; i < 3; i++) { t.charges.schedule('throw'); t.timers.at(-1)!.run(); }
    expect(t.log).toHaveBeenCalledTimes(1);
  });
});

describe('nativeUse', () => {
  const fn = () => vi.fn();
  it('eats food when the eat action exists', () => {
    const h = { EatItem: fn(), DrinkItem: fn(), UseItem: fn(), GetEatAction: vi.fn(() => ({})), GetDrinkAction: vi.fn(() => null) };
    expect(nativeUse(h, 'id')).toBe('EatItem');
  });
  it('drinks a drink', () => {
    const h = { EatItem: fn(), DrinkItem: fn(), GetEatAction: vi.fn(() => null), GetDrinkAction: vi.fn(() => ({})) };
    expect(nativeUse(h, 'id')).toBe('DrinkItem');
  });
  it('prefers ConsumeItem when it is callable', () => {
    expect(nativeUse({ ConsumeItem: fn(), EatItem: fn(), GetEatAction: vi.fn(() => ({})) }, 'id')).toBe('ConsumeItem');
  });
  it('falls back to UseItem for drugs and boosters', () => {
    const h = { EatItem: fn(), DrinkItem: fn(), UseItem: fn(), GetEatAction: vi.fn(() => null), GetDrinkAction: vi.fn(() => null) };
    expect(nativeUse(h, 'id')).toBe('UseItem');
  });
  it('returns null when the helper exposes nothing callable', () => {
    expect(nativeUse({}, 'id')).toBeNull();
    expect(nativeUse(undefined, 'id')).toBeNull();
  });
  it('ignores an action lookup that throws', () => {
    const h = { EatItem: fn(), UseItem: fn(), GetEatAction: vi.fn(() => { throw new Error('x'); }) };
    expect(nativeUse(h, 'id')).toBe('UseItem');
  });
});
