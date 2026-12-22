import { afterEach, expect, it, vi } from 'vitest';
import { createWalkSmoking, walkSmokeBlocked } from '../src/places/walk-smoke';

afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });
function setup() {
  vi.useFakeTimers();
  const actor = {};
  const upper = { warm: vi.fn(async () => true), play: vi.fn(), fade: vi.fn(), stop: vi.fn() };
  const props = { hold: vi.fn(), drop: vi.fn() };
  const d = { interaction: vi.fn(), actor: () => actor, upper, props, random: () => 0.5, meta: vi.fn(), ended: vi.fn(),
    blocked: vi.fn(() => false), log: vi.fn() };
  return { ...d, actor, walk: createWalkSmoking(d) };
}
it('lights, attaches at 1500 ms and repeats independently timed puffs', async () => {
  const { walk, upper, actor, props, meta } = setup();
  expect(await walk.start()).toBe(true);
  expect(meta).toHaveBeenCalledWith('prop');
  expect(upper.play).toHaveBeenCalledWith(actor, 'smoke_light', 400);
  vi.advanceTimersByTime(1499);
  expect(props.hold).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(props.hold).toHaveBeenCalledWith('Items.crowd_cigarette_i_stick', 'AttachmentSlots.WeaponRight');
  vi.advanceTimersByTime(2200 + 10999);
  expect(upper.play).toHaveBeenLastCalledWith(actor, 'smoke_hold');
  vi.advanceTimersByTime(1);
  expect(upper.play).toHaveBeenLastCalledWith(actor, 'smoke_puff');
  vi.advanceTimersByTime(3077);
  expect(upper.play).toHaveBeenLastCalledWith(actor, 'smoke_hold');
});
it.each(['H', 'vehicle', 'combat', 'dead', 'emote', 'place'])('throws once on %s and fades the layer', async mode => {
  const { walk, upper, actor, props, meta, blocked, ended } = setup();
  await walk.start(); vi.advanceTimersByTime(2000);
  if (mode === 'H') walk.stop();
  else {
    blocked.mockImplementation(() => walkSmokeBlocked({
      vehicle: false, combat: false, dead: false, emote: false, place: false, [mode]: true,
    }));
    vi.advanceTimersByTime(250);
  }
  expect(upper.play).toHaveBeenLastCalledWith(actor, 'smoke_throw');
  expect(ended).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1099); expect(props.drop).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(props.drop).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(859); expect(upper.fade).toHaveBeenCalledWith(actor, 0, 400);
  vi.advanceTimersByTime(500); expect(meta).toHaveBeenLastCalledWith(false);
  expect(vi.getTimerCount()).toBe(0);
});
it('clears immediately without throwing and refuses failed warmup', async () => {
  const { walk, upper, props } = setup();
  upper.warm.mockResolvedValueOnce(false);
  expect(await walk.start()).toBe(false);
  expect(upper.play).not.toHaveBeenCalled();
  await walk.start(); vi.advanceTimersByTime(1600); walk.clear();
  expect(props.drop).toHaveBeenCalledOnce();
  expect(upper.play).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it('reports one start and end through throw and repeated cleanup', async () => {
  const { walk, interaction, blocked, upper } = setup();
  blocked.mockReturnValueOnce(walkSmokeBlocked({
    enabled: false, vehicle: false, combat: false, dead: false, emote: false, place: false,
  }));
  expect(await walk.start()).toBe(false);
  expect(upper.warm).not.toHaveBeenCalled();
  await walk.start();
  walk.stop(); walk.stop();
  vi.advanceTimersByTime(6000);
  walk.clear();
  expect(interaction.mock.calls).toEqual([[true], [false]]);
});
