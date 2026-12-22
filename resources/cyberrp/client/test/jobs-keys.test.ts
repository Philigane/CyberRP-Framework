import { describe, expect, it, vi } from 'vitest';
import { createJobsKeys, type JobsWindow } from '../src/jobs-keys';
import type { ProposalView } from '../../shared/jobs-ui';

const menu = { targetId: 2, targetName: 'Bob', actions: [{ kind: 'recruit' as const, orgId: 1, orgName: 'NCPD' }] };
const proposal = (expiresAt = 10_000): ProposalView => ({ id: 1, kind: 'fine', orgName: 'NCPD', amount: 90, reason: 'Excès', expiresAt, accounts: [] });

function setup(over: { free?: boolean; nearby?: boolean; answer?: typeof menu | null } = {}) {
  let shown: JobsWindow | undefined;
  const state = { free: over.free ?? true, nearby: over.nearby ?? true };
  const ask = vi.fn(async () => (over.answer === undefined ? menu : over.answer));
  const keys = createJobsKeys({
    free: () => state.free, current: () => shown?.mode, playerNearby: () => state.nearby,
    look: () => ({ origin: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 1, z: 0 } }),
    menu: ask, show: v => { shown = v; }, close: () => { shown = undefined; }, log: vi.fn(),
  });
  const flush = () => new Promise(r => setTimeout(r, 0));
  return { keys, ask, state, flush, shown: () => shown };
}

describe('jobs keys', () => {
  it('F without a player nearby never asks the server: the native interaction stays', async () => {
    const t = setup({ nearby: false });
    t.keys.interact();
    await t.flush();
    expect(t.ask).not.toHaveBeenCalled();
    expect(t.shown()).toBeUndefined();
  });
  it('F with no character or another menu open does nothing', async () => {
    const t = setup({ free: false });
    t.keys.interact();
    await t.flush();
    expect(t.ask).not.toHaveBeenCalled();
  });
  it('F opens the menu the server answers; nothing when no target', async () => {
    const t = setup();
    t.keys.interact();
    await t.flush();
    expect(t.shown()).toEqual({ mode: 'interact', menu });
    const n = setup({ answer: null });
    n.keys.interact();
    await n.flush();
    expect(n.shown()).toBeUndefined();
  });
  it('the panel key toggles the panel, not over another menu', () => {
    const t = setup();
    t.keys.panel();
    expect(t.shown()).toEqual({ mode: 'panel' });
    t.keys.panel();
    expect(t.shown()).toBeUndefined();
    t.state.free = false;
    t.keys.panel();
    expect(t.shown()).toBeUndefined();
  });
  it('a proposal waits while another menu is open, then shows; an expired one is dropped', () => {
    const t = setup({ free: false });
    t.keys.proposal(proposal());
    expect(t.shown()).toBeUndefined();
    t.state.free = true;
    t.keys.poll(0);
    expect(t.shown()).toMatchObject({ mode: 'prompt' });
    t.keys.proposal(null);
    expect(t.shown()).toBeUndefined();
    t.state.free = false;
    t.keys.proposal(proposal(5));
    t.state.free = true;
    t.keys.poll(6);
    expect(t.shown()).toBeUndefined();
  });
});
