import { describe, expect, it, vi } from 'vitest';
import { createRemoveFilter } from '../src/inventory/filter';
import { createDefaultUse } from '../src/inventory/use-default';

function setup() {
  const held = new Map<string, number>([['Items.FoodBurger', 0]]);
  const timers: (() => void)[] = [];
  const calls: string[] = [];
  const deps = {
    quantityOf: (item: string) => held.get(item) ?? 0,
    give: vi.fn((item: string) => { calls.push('give'); held.set(item, (held.get(item) ?? 0) + 1); }),
    consume: vi.fn((_item: string): string | void => { calls.push('consume'); return 'EatItem'; }),
    take: vi.fn((item: string) => { calls.push('take'); held.set(item, (held.get(item) ?? 0) - 1); }),
    forgive: vi.fn((_item: string) => { calls.push('forgive'); }),
    later: (run: () => void) => { timers.push(run); },
    log: vi.fn(),
    native: vi.fn(() => true),
    applyEffects: vi.fn((_item: string) => { calls.push('effects'); }),
    diagnose: vi.fn(), animate: vi.fn(),
  };
  return { held, timers, calls, deps, use: createDefaultUse(deps) };
}

describe('default use of a consumable', () => {
  it('gives one copy, then asks the game to consume it', () => {
    const t = setup();
    t.use.use('Items.FoodBurger');
    expect(t.calls).toEqual(['give', 'consume']);
    expect(t.deps.log).toHaveBeenCalledWith('CyberRP: [inventory] use Items.FoodBurger via ItemActionsHelper.EatItem');
  });

  it('leaves the copy alone when the game removed it in time', () => {
    const t = setup();
    t.use.use('Items.FoodBurger');
    t.held.set('Items.FoodBurger', 0); // the game ate it
    t.timers.forEach(run => { run(); });
    expect(t.deps.take).not.toHaveBeenCalled();
    expect(t.deps.forgive).not.toHaveBeenCalled();
  });

  it('removes the copy itself, forgiving the announced removal first, when the game kept it', () => {
    const t = setup();
    t.use.use('Items.FoodBurger');
    t.timers.forEach(run => { run(); });
    expect(t.calls).toEqual(['give', 'consume', 'forgive', 'take']);
    expect(t.held.get('Items.FoodBurger')).toBe(0);
  });

  it('removes the copy at once and logs when the game call fails', () => {
    const t = setup();
    t.deps.consume.mockImplementation(() => { throw new Error('nope'); });
    t.use.use('Items.FoodBurger');
    expect(t.calls).toEqual(['give', 'forgive', 'take']);
    expect(t.deps.log).toHaveBeenCalledWith('CyberRP: [inventory] use failed Items.FoodBurger', expect.any(Error));
    t.timers.forEach(run => { run(); });
    expect(t.deps.take).toHaveBeenCalledTimes(1);
  });

  it('never throws when giving the copy fails', () => {
    const t = setup();
    t.deps.give.mockImplementation(() => { throw new Error('no game'); });
    expect(() => t.use.use('Items.FoodBurger')).not.toThrow();
    expect(t.deps.consume).not.toHaveBeenCalled();
  });
});

describe('default use without the native helper', () => {
  it('applies the record effects, adds no copy, and says which path served', () => {
    const t = setup();
    t.deps.native.mockReturnValue(false);
    t.use.use('Items.FoodBurger');
    expect(t.calls).toEqual(['effects']);
    expect(t.deps.give).not.toHaveBeenCalled();
    expect(t.deps.log).toHaveBeenCalledWith('CyberRP: [inventory] use Items.FoodBurger via record effects');
    expect(t.timers).toEqual([]);
  });
  it('logs the helper properties once, on the first failure only', () => {
    const t = setup();
    t.deps.native.mockReturnValue(false);
    t.deps.applyEffects.mockImplementation(() => { throw new Error('nope'); });
    t.use.use('Items.FoodBurger');
    t.use.use('Items.FoodBurger');
    expect(t.deps.log).toHaveBeenCalledWith('CyberRP: [inventory] use failed Items.FoodBurger', expect.any(Error));
    expect(t.deps.diagnose).toHaveBeenCalledTimes(1);
  });
});

describe('remove filter unexpect', () => {
  it('takes back an announced removal so it is no longer taken for the mirror', () => {
    const removes = createRemoveFilter();
    removes.expect('Items.FoodBurger', 1);
    removes.unexpect('Items.FoodBurger', 1);
    expect(removes.classify('Items.FoodBurger', -1)).toBe('other');
  });
  it('never goes below zero', () => {
    const removes = createRemoveFilter();
    removes.unexpect('Items.FoodBurger', 5);
    removes.expect('Items.FoodBurger', 1);
    expect(removes.classify('Items.FoodBurger', -1)).toBe('mirror');
  });
});

it.each([true, false])('animates only after a successful effect (native=%s)', native => {
  const { use, deps } = setup();
  deps.native.mockReturnValue(native);
  const effect = native ? deps.consume : deps.applyEffects;
  use.use('Items.FoodBurger');
  expect(effect.mock.invocationCallOrder[0]).toBeLessThan(deps.animate.mock.invocationCallOrder[0]!);
  expect(deps.animate).toHaveBeenCalledWith('Items.FoodBurger');
  effect.mockImplementationOnce(() => { throw Error('failed'); });
  use.use('Items.FoodBurger');
  expect(deps.animate).toHaveBeenCalledOnce();
});
