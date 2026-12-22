import { expect, it } from 'vitest';
import { keyConfigDefaults, parseConfig } from '../../src/config/config';

const env = {
  CYBERRP_DB_HOST: 'localhost',
  CYBERRP_DB_PORT: '3306',
  CYBERRP_DB_NAME: 'test',
  CYBERRP_DB_USER: 'test',
  CYBERRP_DB_PASSWORD: 'test',
};
it('validates configured keys', () => {
  expect(
    parseConfig(
      { keys: { defaults: { 'cyberrp:vehicles.lock': 'IK_J' } } },
      env,
    ).keys.defaults,
  ).toEqual({ 'cyberrp:vehicles.lock': 'IK_J' });
  expect(() =>
    parseConfig(
      { keys: { defaults: { 'cyberrp:vehicles.lock': 'IK_Escape' } } },
      env,
    ),
  ).toThrow();
});
it('keeps vehicle defaults unless explicitly overridden, including null', () => {
  expect(
    keyConfigDefaults(parseConfig({ vehicles: { lockKey: 'IK_U' } }, env))
      .defaults['cyberrp:vehicles.lock'],
  ).toBe('IK_U');
  expect(
    keyConfigDefaults(
      parseConfig(
        {
          vehicles: { lockKey: 'IK_U' },
          keys: { defaults: { 'cyberrp:vehicles.lock': null } },
        },
        env,
      ),
    ).defaults['cyberrp:vehicles.lock'],
  ).toBeNull();
});

it('supplies utility and service trunk defaults and respects overrides', () => {
  expect(parseConfig({}, env).vehicles.trunkCapacity).toMatchObject({ sport: 20, utility: 80, service: 40 });
  expect(parseConfig({ vehicles: { trunkCapacity: { utility: 99 } } }, env).vehicles.trunkCapacity)
    .toMatchObject({ sport: 20, utility: 99, service: 40 });
});
