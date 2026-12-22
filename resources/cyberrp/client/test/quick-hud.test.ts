import { describe, expect, it, vi } from 'vitest';
import { createQuickHud, quickHudItem } from '../src/inventory/quick-hud';

const hud = (heal: [string | null, number], thrown: [string | null, number]) => ({
  hud: { heal: { item: heal[0], quantity: heal[1] }, throw: { item: thrown[0], quantity: thrown[1] } },
});
const none = hud([null, 0], [null, 0]);

describe('quick items sent to the page', () => {
  it('are the heal and throwable slots with their quantities, or nothing', () => {
    expect(quickHudItem(hud(['Items.FirstAidWhiffV0', 3], [null, 0]))).toEqual(hud(['Items.FirstAidWhiffV0', 3], [null, 0]).hud);
    expect(quickHudItem(undefined)).toBeNull();
  });

  it('pushes only changes, hides while no character is in the world, and re-sends on refresh', () => {
    const show = vi.fn();
    const quick = createQuickHud(show);
    quick.update(hud(['a', 3], [null, 0])); // not in the world yet
    expect(show).not.toHaveBeenCalled();
    quick.setPresent(true);
    expect(show).toHaveBeenLastCalledWith(hud(['a', 3], [null, 0]).hud);
    quick.update(hud(['a', 3], [null, 0]));
    expect(show).toHaveBeenCalledTimes(1);
    quick.update(hud(['a', 3], ['g', 2]));
    expect(show).toHaveBeenLastCalledWith(hud(['a', 3], ['g', 2]).hud);
    quick.update(hud([null, 0], ['g', 2])); // healed down to zero: the empty square stays
    expect(show).toHaveBeenLastCalledWith(hud([null, 0], ['g', 2]).hud);
    quick.update(undefined);
    expect(show).toHaveBeenLastCalledWith(null);
    quick.update(none);
    quick.refresh();
    expect(show).toHaveBeenCalledTimes(6);
    quick.setPresent(false);
    expect(show).toHaveBeenLastCalledWith(null);
    quick.update(hud(['a', 1], [null, 0])); // without a character the page keeps receiving nothing
    expect(show).toHaveBeenCalledTimes(7);
  });

  it('never throws when the page is not there', () => {
    const quick = createQuickHud(() => { throw new Error('no page'); });
    expect(() => { quick.setPresent(true); quick.update(hud(['a', 1], [null, 0])); }).not.toThrow();
  });
});
