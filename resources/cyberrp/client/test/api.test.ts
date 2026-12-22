import { expect, it, vi } from 'vitest';
import { interactionSettings } from '../../shared/interaction-settings';
import { createClientApi } from '../src/api';

it('keeps the seated interaction open after throwing a cigarette and deduplicates cleanup', () => {
  const api = createClientApi();
  const seen = vi.fn();
  const off = api.handle.on('interaction', seen);
  api.interaction('bench', true);
  api.interaction('smoke', true);
  api.interaction('smoke', false);
  api.interaction('smoke', false);
  api.interaction('consume', true);
  api.interaction('consume', true);
  api.interaction('consume', false);
  api.interaction('bench', false);
  off();
  api.interaction('rail', true);
  expect(seen.mock.calls.map(([e]) => [e.kind, e.started])).toEqual([
    ['bench', true], ['smoke', true], ['smoke', false], ['consume', true], ['consume', false], ['bench', false],
  ]);
});

it('publishes only client settings and defaults missing or invalid values', () => {
  const flags = { places: false, cigarette: false, consumables: false, reach: 1.75 };
  expect(interactionSettings({ ...flags, cigaretteSeconds: 30, extension: true })).toEqual(flags);
  expect(interactionSettings({ reach: -1 })).toEqual({
    places: true, cigarette: true, consumables: true, reach: 1.35,
  });
});
