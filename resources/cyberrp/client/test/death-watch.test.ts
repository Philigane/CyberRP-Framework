import { expect, it } from 'vitest';
import { createDeathWatch } from '../src/death/watch';
import { createGuard } from '../src/keys/guard';
const cfg = { enabled: true, minZ: -150, fallSeconds: 10, minDropPerSecond: 5 };
const sample = {
  loaded: true,
  loading: false,
  down: false,
  ack: false,
  z: 100,
  vehicle: false,
  noclip: false,
  moving: false,
};
it('resends until acknowledged and ignores loading or no character', () => {
  const watch = createDeathWatch();
  const dead = { ...sample, down: true };
  expect(watch(0, { ...dead, loaded: false }, cfg)).toBeUndefined();
  expect(watch(100, { ...dead, loading: true }, cfg)).toBeUndefined();
  expect(watch(500, dead, cfg)).toBe('down');
  expect(watch(2499, dead, cfg)).toBeUndefined();
  expect(watch(2500, dead, cfg)).toBe('down');
  expect(watch(5000, { ...dead, ack: true }, cfg)).toBeUndefined();
});
it('requires sustained falling, resets on ascent and checks average', () => {
  for (const mode of ['fast', 'slow', 'rise']) {
    const watch = createDeathWatch();
    for (let i = 0; i <= 21; i++) {
      const z = 100 - i * (mode === 'slow' ? 1 : 3) + (mode === 'rise' && i === 19 ? 5 : 0);
      expect(watch(i * 500, { ...sample, z }, cfg)).toBe(mode === 'fast' && i === 21 ? 'fall' : undefined);
    }
  }
});
it('excludes travel, vehicle, noclip, down, loading and disabled rescue', () => {
  for (const key of ['moving', 'vehicle', 'noclip', 'ack', 'loading'])
    expect(createDeathWatch()(0, { ...sample, z: -151, [key]: true }, cfg)).toBeUndefined();
  expect(createDeathWatch()(0, { ...sample, z: -151 }, { ...cfg, enabled: false })).toBeUndefined();
  expect(createDeathWatch()(0, { ...sample, z: -151 }, cfg)).toBe('fall');
});
it('allows only F7 and abandon while down', () => {
  const guard = createGuard({
    down: () => true,
    characterLoaded: () => true,
    loading: () => false,
    route: () => '/',
    view: () => ({}),
    gameMenuOpen: () => false,
    capturing: () => false,
    textFocus: () => false,
  });
  const allowed = (id: string) => guard.allowed({ id: 'cyberrp:' + id } as never);
  expect(allowed('vehicles.lock')).toBe(false);
  expect(allowed('admin.menu')).toBe(true);
  expect(allowed('death.abandon')).toBe(true);
});
