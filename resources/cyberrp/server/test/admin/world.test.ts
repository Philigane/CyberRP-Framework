import type { RPPlayer } from '@cyberrp/sdk/types';
import { describe, expect, it, vi } from 'vitest';
import { createAdminWorld } from '../../src/admin/world';
import { createWorldEntities } from '../../src/world/entities';

const admin = { id: 1, accountId: 7 } as unknown as RPPlayer;

function setup(opts: { allowed?: boolean; dimension?: number } = {}) {
  const registry = createWorldEntities({ now: () => 1000 });
  const log = vi.fn();
  const world = createAdminWorld({
    allowed: (id, permission) => (opts.allowed ?? true) && id === 1 && permission === 'world' ? admin : undefined,
    position: () => ({ x: 0, y: 0, z: 0 }),
    dimension: () => opts.dimension ?? 0,
    registry,
    bagContents: (pileId) => (pileId === 5 ? 'Items.a x2, Items.b x1' : undefined),
    log,
  });
  const add = (kind: 'bag' | 'vehicle', x: number, dimension = 0, extra: object = {}, destroy = vi.fn()) =>
    registry.add({ kind, position: { x, y: 0, z: 0 }, dimension, createdBy: null, label: `${kind}@${x}`, ...extra }, destroy);
  return { registry, log, world, add };
}

describe('admin world', () => {
  it('list without the world permission returns null', () => {
    const { world, add } = setup({ allowed: false });
    add('bag', 3);
    expect(world.list(1, 50)).toBeNull();
  });

  it('list returns entities in radius and same dimension, sorted', () => {
    const { world, add } = setup();
    add('vehicle', 20, 0, { createdBy: { accountId: 1, characterId: 2, name: 'Jo Doe' } });
    add('bag', 3.14);
    add('bag', 4, 1);
    add('bag', 90);
    const list = world.list(1, 50)!;
    expect(list.map((e) => [e.kind, e.distance, e.createdBy])).toEqual([['bag', 3.1, null], ['vehicle', 20, 'Jo Doe']]);
    expect(list[0]).toMatchObject({ label: 'bag@3.14', createdAt: 1000 });
  });

  it('remove logs one line with bag contents', async () => {
    const { world, add, log, registry } = setup();
    const destroy = vi.fn();
    const e = add('bag', 3, 0, { ref: 5, label: 'pile' }, destroy);
    expect(await world.remove(1, e.id)).toBe(true);
    expect(destroy).toHaveBeenCalled();
    expect(registry.get(e.id)).toBeUndefined();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(`CyberRP: admin 7 removed bag #${e.id} (pile) at 3.0,0.0,0.0 dim 0; contents: Items.a x2, Items.b x1`);
  });

  it('remove refuses an entity of another dimension', async () => {
    const { world, add, log } = setup();
    const destroy = vi.fn();
    const e = add('bag', 3, 1, {}, destroy);
    expect(await world.remove(1, e.id)).toBe(false);
    expect(destroy).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it('remove refuses when not allowed, unknown, too far or destroy fails', async () => {
    const denied = setup({ allowed: false });
    const a = denied.add('bag', 3);
    expect(await denied.world.remove(1, a.id)).toBe(false);
    const { world, add, log } = setup();
    expect(await world.remove(1, 999)).toBe(false);
    expect(await world.remove(1, add('bag', 250).id)).toBe(false);
    const failing = add('bag', 3, 0, {}, vi.fn(() => { throw new Error('busy'); }));
    expect(await world.remove(1, failing.id)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it('removeNear removes only the chosen kinds and logs one line each', async () => {
    const { world, add, log } = setup();
    add('bag', 3);
    add('bag', 6);
    const v = add('vehicle', 4);
    expect(await world.removeNear(1, 50, ['bag'])).toBe(2);
    expect(log).toHaveBeenCalledTimes(2);
    expect(world.list(1, 50)!.map((e) => e.id)).toEqual([v.id]);
  });

  it('removeNear keeps entities of other dimensions', async () => {
    const { world, add, registry } = setup();
    const other = add('bag', 3, 1);
    add('bag', 4);
    expect(await world.removeNear(1, 50, ['bag'])).toBe(1);
    expect(registry.get(other.id)).toBeDefined();
  });

  it('removeNear returns null when not allowed and counts only successes', async () => {
    expect(await setup({ allowed: false }).world.removeNear(1, 50, ['bag'])).toBeNull();
    const { world, add } = setup();
    add('bag', 3);
    add('bag', 4, 0, {}, vi.fn(() => { throw new Error('x'); }));
    expect(await world.removeNear(1, 50, ['bag'])).toBe(1);
  });
});
