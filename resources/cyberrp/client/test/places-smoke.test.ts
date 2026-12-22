import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSmoking } from '../src/places/smoke';
afterEach(() => vi.useRealTimers());
function setup() {
  const calls: string[] = [];
  const d = { seated: () => ({ kind: 'bench' as const, x: 0, y: 0, z: 0, yaw: 0 }),
    ready: () => true, blocked: () => false,
    props: { hold: vi.fn(() => calls.push('hold')), drop: vi.fn(() => calls.push('drop')) },
    jump: vi.fn((tag: string) => calls.push(tag)), leave: vi.fn(),
  };
  return { d, calls, smoke: createSmoking(d) };
}
describe('seated smoking', () => {
  it('holds the cigarette, jumps to smoke, then drops before the exit tag', () => {
    const { d, calls, smoke } = setup(); smoke.start();
    expect(d.props.hold).toHaveBeenCalledWith('Items.crowd_cigarette_i_stick', 'AttachmentSlots.WeaponRight');
    expect(smoke.smoking()).toBe(true); smoke.stop(); smoke.stop();
    expect(calls).toEqual(['hold', 'smoke', 'drop', 'exit']);
    expect(d.leave).toHaveBeenCalledOnce();
  });
  it('refuses blocked or unfinished poses without holding a prop', () => {
    const { d, smoke } = setup(); d.blocked = () => true; smoke.start();
    expect(smoke.smoking()).toBe(false); d.blocked = () => false; d.ready = () => false; smoke.start();
    expect(d.props.hold).not.toHaveBeenCalled();
  });
  it('clears immediately when the pose disappears', () => {
    vi.useFakeTimers(); const { d, smoke } = setup(); smoke.start(); d.ready = () => false;
    vi.advanceTimersByTime(250); expect(smoke.smoking()).toBe(false);
    expect(d.jump).not.toHaveBeenCalledWith('exit');
  });
});

it.each([null, { kind: 'rail' as const, x: 0, y: 0, z: 0, yaw: 0 }])('refuses unsupported posture %j', place => {
  const { d } = setup(); const smoke = createSmoking({ ...d, seated: () => place });
  smoke.start(); expect(smoke.smoking()).toBe(false); expect(d.props.hold).not.toHaveBeenCalled();
});
it('cleans up a failed game jump without confirming smoking', () => {
  const { d, smoke } = setup(); d.jump.mockImplementation(() => { throw new Error('unavailable'); });
  smoke.start(); expect(smoke.smoking()).toBe(false); expect(d.props.drop).toHaveBeenCalledOnce();
});
