import { describe, expect, it, vi } from 'vitest';
import { createVehicleLocks, type VehicleEntity } from '../src/vehicles';

function setup() {
  const entities = new Map<number, VehicleEntity & { lock: ReturnType<typeof vi.fn>; unlock: ReturnType<typeof vi.fn> }>();
  const make = (destroyed = false) => ({ lock: vi.fn(), unlock: vi.fn(), destroyed: vi.fn(() => destroyed) });
  const timers: (() => void)[] = [];
  const d = {
    game: { entity: (netId: number) => entities.get(netId) },
    free: vi.fn(() => true),
    toggleLock: vi.fn(async () => ({ ok: true as const, plate: 'NC-0001-AA', locked: true })),
    trunkAt: vi.fn(async () => 'NC-0001-AA' as string | null),
    openTrunk: vi.fn(), reportDestroyed: vi.fn(async () => ({ ok: true })), notify: vi.fn(),
    setTimer: (fn: () => void) => { timers.push(fn); }, log: vi.fn(),
  };
  return { locks: createVehicleLocks(d), d, entities, make, timers };
}
const keys = { lock: 'IK_L', trunk: 'IK_K' };

describe('owned vehicle locks on the client', () => {
  it('quest-locks every locked vehicle, chip holders included, and unlocks the others', () => {
    const h = setup(); const a = h.make(); const b = h.make(); h.entities.set(1, a); h.entities.set(2, b);
    h.locks.state({ keys, items: [
      { netId: 1, plate: 'NC-0001-AA', locked: true, access: false },
      { netId: 2, plate: 'NC-0002-AA', locked: true, access: true },
      { netId: 3, plate: 'NC-0003-AA', locked: false, access: false },
    ] });
    const c = h.make(); h.entities.set(3, c);
    h.locks.state({ keys, items: [
      { netId: 1, plate: 'NC-0001-AA', locked: true, access: false },
      { netId: 2, plate: 'NC-0002-AA', locked: true, access: true },
      { netId: 3, plate: 'NC-0003-AA', locked: false, access: true },
    ] });
    expect(a.lock).toHaveBeenCalledTimes(1);
    expect(b.lock).toHaveBeenCalledTimes(1);
    expect(b.unlock).not.toHaveBeenCalled();
    expect(c.unlock).toHaveBeenCalledTimes(1);
  });
  it('reapplies the lock after the vehicle streams in again', () => {
    const h = setup(); const a = h.make(); h.entities.set(1, a);
    h.locks.state({ keys, items: [{ netId: 1, plate: 'NC-0001-AA', locked: true, access: false }] });
    h.locks.streamIn(1); h.locks.streamIn(9);
    expect(h.timers).toHaveLength(1);
    h.timers[0]!();
    expect(a.lock).toHaveBeenCalledTimes(2);
  });
  it('reports a wreck once', () => {
    const h = setup(); h.entities.set(1, h.make(true));
    h.locks.state({ keys, items: [{ netId: 1, plate: 'NC-0001-AA', locked: false, access: false }] });
    h.locks.pollDestroyed(); h.locks.pollDestroyed();
    expect(h.d.reportDestroyed).toHaveBeenCalledTimes(1);
    expect(h.d.reportDestroyed).toHaveBeenCalledWith(1);
  });
  it('routes the configured keys to the lock and the trunk', async () => {
    const h = setup();
    h.locks.state({ keys: { lock: 'IK_U', trunk: 'IK_J' }, items: [] });
    await h.locks.key('IK_L');
    expect(h.d.toggleLock).not.toHaveBeenCalled();
    await h.locks.key('IK_U');
    expect(h.d.notify).toHaveBeenCalledWith('locked');
    await h.locks.key('IK_J');
    expect(h.d.openTrunk).toHaveBeenCalledWith('NC-0001-AA');
  });
  it('ignores keys while a screen has the focus', async () => {
    const h = setup(); h.d.free.mockReturnValue(false);
    await h.locks.key('IK_L');
    expect(h.d.toggleLock).not.toHaveBeenCalled();
  });
  it('opens our trunk screen once when the native trunk opens', async () => {
    const h = setup(); const a = { ...h.make(), trunkOpen: vi.fn(() => true) }; h.entities.set(1, a);
    h.locks.state({ keys, items: [{ netId: 1, plate: 'NC-0001-AA', locked: false, access: true }] });
    h.locks.pollTrunks(); h.locks.pollTrunks();
    await new Promise(r => setTimeout(r, 0));
    expect(h.d.trunkAt).toHaveBeenCalledTimes(1);
    a.trunkOpen.mockReturnValue(false); h.locks.pollTrunks();
    a.trunkOpen.mockReturnValue(true); h.locks.pollTrunks();
    await new Promise(r => setTimeout(r, 0));
    expect(h.d.trunkAt).toHaveBeenCalledTimes(2);
  });
});
