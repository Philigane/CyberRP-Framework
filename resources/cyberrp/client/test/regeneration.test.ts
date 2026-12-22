import { beforeEach, expect, it, vi } from 'vitest';
import {
  gamedataStatType as Stat,
  gameStatModifierType as Mode,
  gamedataStatPoolType,
  gameStatPoolModificationTypes,
} from '@cybermp/client-types/enums';
import { createDeathGame } from '../src/death/game';

import {
  regenerationStep,
  initialRegeneration,
  modifierPlan,
  additiveCorrection,
} from '../src/death/regeneration';

const native = vi.hoisted(() => ({
  RequestSettingModifier: vi.fn(),
  RequestResetingModifier: vi.fn(),
  AddModifier: vi.fn((_id: unknown, _modifier: unknown) => true),
  RemoveModifier: vi.fn((_id: unknown, _modifier: unknown) => true),
  GetStatValue: vi.fn(() => 0),
  player: vi.fn<() => { GetEntityID(): { hash: number } } | undefined>(),
}));
vi.mock('../src/mp', () => ({
  mp: {
    game: {
      onInit: vi.fn(),
      GetPlayer: native.player,
      ScriptGameInstance: { GetStatPoolsSystem: () => native, GetStatsSystem: () => native },
      gameConstantStatModifierData_Deprecated: class {},
      gameStatPoolModifier: class {
        enabled = true;
      },
    },
  },
}));

it('waits for config and character, reapplies on spawn and restores defaults on changes', () => {
  const before = regenerationStep(initialRegeneration, false);
  expect(before.request).toBeUndefined();
  const entered = regenerationStep(before, 'loaded');
  expect(entered.request).toBe('disable');
  expect(regenerationStep(entered, false).request).toBeUndefined();
  expect(regenerationStep(entered, 'spawn').request).toBe('disable');
  const enabled = regenerationStep(entered, true);
  expect(enabled.request).toBe('reset');
  expect(regenerationStep(enabled, 'spawn').request).toBe('reset');
  expect(regenerationStep(enabled, false).request).toBe('disable');
});
it('also handles settings arriving after load and forgets the previous session', () => {
  const loaded = regenerationStep(initialRegeneration, 'loaded');
  expect(loaded.request).toBeUndefined();
  const disabled = regenerationStep(loaded, false);
  expect(disabled.request).toBe('disable');
  const dropped = regenerationStep(disabled, 'drop');
  expect(dropped.request).toBe('reset');
  expect(regenerationStep(dropped, 'spawn').request).toBeUndefined();
  expect(regenerationStep(dropped, 'loaded').request).toBeUndefined();
});

const stats = [
  Stat.HealthOutOfCombatRegenEnabled,
  Stat.HealthOutOfCombatRegenRate,
  Stat.HealthInCombatRegenEnabled,
  Stat.HealthInCombatRegenRate,
];
const body = (hash: number) => ({ GetEntityID: () => ({ hash }) });
beforeEach(() => {
  vi.clearAllMocks();
  native.player.mockReturnValue(body(99));
  native.GetStatValue.mockReturnValue(0);
});

it('plans only the four regeneration stats and forgets references on entity change', () => {
  const previous = { hash: 99, modifiers: [{ ref: 1 }] };
  expect(modifierPlan(previous, 99, false)).toEqual({ remove: previous.modifiers, add: stats });
  expect(modifierPlan(previous, 99, true)).toEqual({ remove: previous.modifiers, add: [] });
  expect(modifierPlan(previous, 101, false)).toEqual({ remove: [], add: stats });
  expect(modifierPlan(previous, 101, true)).toEqual({ remove: [], add: [] });
  expect(additiveCorrection(0)).toBeUndefined();
  expect(additiveCorrection(NaN)).toBeUndefined();
  expect(additiveCorrection(2.5)).toBe(-2.5);
});

it('installs before the pool request and removes only our exact references before reset', () => {
  const log = vi.fn();
  const game = createDeathGame(() => true, log);
  const target = [{ hash: 99 }, gamedataStatPoolType.Health, gameStatPoolModificationTypes.Regeneration];
  native.player.mockReturnValueOnce(undefined);
  expect(game.regeneration(false)).toBe(false);
  expect(game.regeneration(false)).toBe(true);
  const refs = native.AddModifier.mock.calls.map((args) => args[1]);
  expect(refs).toEqual(
    stats.map((statType) => expect.objectContaining({ statType, modifierType: Mode.Multiplier, value: 0 })),
  );
  expect(native.AddModifier.mock.invocationCallOrder.at(-1)).toBeLessThan(
    native.RequestSettingModifier.mock.invocationCallOrder[0]!,
  );
  expect(native.RequestSettingModifier).toHaveBeenCalledExactlyOnceWith(
    ...target,
    // A disabled modifier lets the engine keep its own regeneration (seen in game).
    expect.objectContaining({ enabled: true, valuePerSec: 0, rangeBegin: 0, rangeEnd: 100 }),
  );
  expect(log).toHaveBeenLastCalledWith('CyberRP: health regeneration enabled=false ooc=0/0 combat=0/0');
  native.GetStatValue.mockReturnValueOnce(1)
    .mockReturnValueOnce(3)
    .mockReturnValueOnce(1)
    .mockReturnValueOnce(2);
  expect(game.regeneration(true)).toBe(true);
  expect(native.RemoveModifier).toHaveBeenCalledTimes(4);
  refs.forEach((ref) => { expect(native.RemoveModifier.mock.calls.some((args) => args[1] === ref)).toBe(true); });
  expect(native.RemoveModifier.mock.invocationCallOrder.at(-1)).toBeLessThan(
    native.RequestResetingModifier.mock.invocationCallOrder[0]!,
  );
  expect(native.RequestResetingModifier).toHaveBeenCalledExactlyOnceWith(...target);
  expect(log).toHaveBeenLastCalledWith('CyberRP: health regeneration enabled=true ooc=1/3 combat=1/2');
});
it('reapplies on the same body and never removes obsolete handles from a new body', () => {
  const game = createDeathGame(() => true, vi.fn());
  game.regeneration(false);
  game.regeneration(false);
  expect(native.RemoveModifier).toHaveBeenCalledTimes(4);
  native.player.mockReturnValue(body(77));
  game.regeneration(false);
  expect(native.RemoveModifier).toHaveBeenCalledTimes(4);
  expect(native.AddModifier).toHaveBeenCalledTimes(12);
});
it('tries additive correction for residuals and reports the final values after the pool request', () => {
  const log = vi.fn();
  const game = createDeathGame(() => true, log);
  native.GetStatValue.mockReturnValueOnce(0).mockReturnValueOnce(3);
  native.RequestSettingModifier.mockImplementationOnce(() => native.GetStatValue.mockReturnValue(2));
  expect(game.regeneration(false)).toBe(false);
  expect(native.AddModifier).toHaveBeenCalledWith(
    { hash: 99 },
    expect.objectContaining({
      statType: Stat.HealthOutOfCombatRegenRate,
      modifierType: Mode.Additive,
      value: -3,
    }),
  );
  expect(log).toHaveBeenLastCalledWith(
    'CyberRP: health regeneration enabled=false ooc=2/2 combat=2/2 not-zeroed',
  );
});

it('retains the remaining references when removal throws and a retry is needed', () => {
  const game = createDeathGame(() => true, vi.fn());
  game.regeneration(false);
  native.RemoveModifier.mockImplementationOnce(() => {
    throw new Error('puppet not ready');
  });
  expect(game.regeneration(true)).toBe(false);
  expect(game.regeneration(true)).toBe(true);
  expect(native.RemoveModifier).toHaveBeenCalledTimes(5);
  expect(native.RequestResetingModifier).toHaveBeenCalledOnce();
});

it('the guard cuts regeneration again on a rise, at most once per cooldown', async () => {
  const { regenGuard } = await import('../src/death/regeneration');
  const guard = regenGuard(5000);
  expect(guard.sample(50, 0)).toBe(false);
  expect(guard.sample(50, 1000)).toBe(false);
  expect(guard.sample(51, 2000)).toBe(true);
  expect(guard.sample(52, 3000)).toBe(false);
  expect(guard.sample(53, 7000)).toBe(true);
  expect(guard.sample(40, 8000)).toBe(false);
  guard.reset();
  expect(guard.sample(90, 20000)).toBe(false);
  expect(guard.sample(NaN, 21000)).toBe(false);
});
