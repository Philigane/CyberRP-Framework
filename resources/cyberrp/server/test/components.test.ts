import { expect, it } from 'vitest';
import { inspectComponents } from '../src/components';
const manifest = 'version = "1.0.0"';
const base = {
  getState: () => 2,
  getTOML: () =>
    manifest + '\nfile = ["./assets/itp/immersive_third_person.archive"]',
};
it('accepts a matching deployment', () =>
  expect(inspectComponents(base)).toEqual([]));
it('distinguishes missing, stopped, mismatched and undeclared assets', () => {
  expect(
    inspectComponents({
      getTOML(name) {
        if (name.endsWith('origins')) throw Error();
        return name.endsWith('itp') ? 'version = "0.9"' : manifest;
      },
      getState: (name) => (name.endsWith('appearance') ? 3 : 2),
    }),
  ).toEqual([
    'cyberrp-appearance: stopped',
    'cyberrp-origins: missing',
    'cyberrp-itp: 0.9 != 1.0.0',
    'hotreload: ITP archive',
  ]);
});
it('reads the manifest CyberMP returns as JSON', () =>
  expect(
    inspectComponents({
      getState: () => 'running',
      getTOML: (name) => JSON.stringify(name === 'hotreload'
        ? { file: ['./assets/itp/immersive_third_person.archive'] }
        : { client_script: ['./client/dist/index.js'], version: '1.0.0' }),
    }),
  ).toEqual([]));
