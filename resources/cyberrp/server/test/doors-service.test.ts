import { expect, it, vi } from 'vitest';
import { fixture, hash, input } from './door-fixture';

it('persists exact ids, emits changes, reloads and removes', async () => {
  const { service: s, rows } = fixture();
  const changed = vi.fn();
  s.onChange(changed);
  await s.assign(input);
  expect(s.get(hash)).toMatchObject({ hash, state: 'closed' });
  expect(s.viewFor(7)[0].allowed).toBe(true);
  expect(s.viewFor(8)[0].allowed).toBe(false);
  expect(await s.toggle(7, hash)).toEqual({ ok: true, state: 'open' });
  expect(rows.get(hash)?.state).toBe('open');
  await s.load();
  expect(s.get(hash)?.state).toBe('open');
  expect(await s.unassign(hash)).toBe(true);
  expect(s.list()).toEqual([]);
  expect(changed).toHaveBeenCalledTimes(3);
});
it('rejects unknown, unauthorized, far and other dimensions without mutation', async () => {
  const { service: s, position } = fixture();
  expect(await s.toggle(7, hash)).toEqual({ ok: false, reason: 'unknown' });
  await s.assign(input);
  expect(await s.toggle(8, hash)).toEqual({ ok: false, reason: 'denied' });
  position.x = 6;
  expect(await s.toggle(7, hash)).toEqual({ ok: false, reason: 'far' });
  position.x = 0;
  position.dimension = 1;
  expect(await s.toggle(7, hash)).toEqual({ ok: false, reason: 'denied' });
  expect(s.get(hash)?.state).toBe('closed');
});
it('serializes simultaneous toggles', async () => {
  const { service: s } = fixture();
  await s.assign(input);
  await Promise.all([s.toggle(7, hash), s.toggle(7, hash)]);
  expect(s.get(hash)?.state).toBe('closed');
});
