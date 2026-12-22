import { expect, it, vi } from 'vitest';
import { createEntryProbe, placeKind, probeTimes } from '../src/places/entry-probe';

it('logs clip durations for a known place at every probe time', () => {
  const log = vi.fn();
  const runs: (() => void)[] = [];
  const probe = createEntryProbe({ duration: () => -1, inWorkspot: () => true, later: (_ms, run) => runs.push(run), log });
  probe({}, 'cyberrp\\interactions\\bench.workspot');
  runs.forEach(run => { run(); });
  expect(log).toHaveBeenCalledTimes(probeTimes.length);
  expect(log.mock.calls[0][0]).toContain('entry 1 bench +0ms workspot=true');
  expect(log.mock.calls[0][0]).toContain('=-1.00');
});

it('ignores workspots that are not places', () => {
  const later = vi.fn();
  createEntryProbe({ duration: () => 1, inWorkspot: () => true, later, log: vi.fn() })({}, 'cyberrp\\interactions\\eat.workspot');
  expect(later).not.toHaveBeenCalled();
  expect(placeKind('cyberrp\\interactions\\wall_back.workspot')).toBe('wall_back');
});
