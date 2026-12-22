import { it, expect, vi } from 'vitest';
import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { Emitter } from '../src/core/emitter';
import { wireNeeds } from '../src/needs/sdk';
import { needsStarve, needsState } from '../src/needs/schema';
it('routes lifecycle and item events to needs and sends per-player settings', () => {
  const bus = new Emitter<CyberRPEvents>();
  const service = { loaded: vi.fn(), dropped: vi.fn(), itemUsed: vi.fn(), death: vi.fn() };
  const send = vi.fn();
  const settings = { hud: false, showBelow: 30, psychosisShowFrom: 25 };
  const sync = wireNeeds(bus, service, settings, send);
  const player = { id: 7, character: { id: 99 } } as never;
  bus.emit('playerLoaded', player);
  sync(7);
  expect(service.loaded).toHaveBeenCalledWith(7);
  expect(send).toHaveBeenCalledWith(7, settings);
  bus.emit('inventory:item:used', { player, item: 'Items.Drink1', source: 'game:consume' } as never);
  expect(service.itemUsed).toHaveBeenCalledWith(7, 'Items.Drink1');
  bus.emit('death', { characterId: 99, reason: 'timeout' });
  expect(service.death).toHaveBeenCalledWith(99, 'timeout');
  bus.emit('playerDropped', { playerId: 7, characterId: 99, accountId: 1 });
  expect(service.dropped).toHaveBeenCalledWith(7, 99);
});
it('bounds state and damage', () => {
  expect(needsState.safeParse({ hunger: 101, thirst: 50, cyberpsychosis: 0 }).success).toBe(false);
  for (const fraction of [0, -1, 1.1]) expect(needsStarve.safeParse({ fraction }).success).toBe(false);
});
