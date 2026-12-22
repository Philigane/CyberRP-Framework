import { vi } from 'vitest';
import type { CyberRPEvents } from '@cyberrp/sdk/types';
import { Emitter } from '../../src/core/emitter';
import { ExtensionRegistry } from '../../src/core/extension-registry';
import { PlayerRegistry } from '../../src/core/player-registry';
import { I18n } from '../../src/i18n/i18n';
import { en } from '../../src/i18n/locales/en';
import { fr } from '../../src/i18n/locales/fr';
import catalogData from '../../../shared/inventory-catalog.json';
import { createCatalog } from '../../src/inventory/catalog';
import { createGround } from '../../src/inventory/ground';
import { createInventoryService } from '../../src/inventory/service';
import { makeCharacter, makeConfig } from '../session/harness';
import { fakeDb } from './fake-db';

export async function setup() {
  const fake = fakeDb();
  const kick = vi.fn();
  const positions = new Map<number, { x: number; y: number; z: number }>();
  const players = new PlayerRegistry({ getMpPosition: id => positions.get(id) ?? ({ x: 0, y: 0, z: 0 }),
    teleport: () => {}, kick, save: async () => {}, });
  const emitter = new Emitter<CyberRPEvents>();
  const config = makeConfig().inventory;
  const catalog = createCatalog(catalogData, config);
  const i18n = new I18n('en');
  i18n.register('', { fr, en }, 'cyberrp');
  const service = createInventoryService({ db: fake.db, players, emitter, catalog, config, i18n, log: vi.fn() });
  const extensions = new ExtensionRegistry({ db: fake.db, players: () => players.states() });
  await extensions.register(service.extension, 'cyberrp');
  async function player(id: number) {
    return players.add({ mpPlayerId: id, accountId: id, character: makeCharacter(id),
      locale: 'en', valid: true, ext: await extensions.loadAll(id) });
  }
  const a = await player(1);
  const b = await player(2);
  const api = service.forOwner('res');
  const notice = vi.fn();
  const dimensions = new Map<number, number>();
  const onCreate = vi.fn();
  const onUpdate = vi.fn();
  const onRemove = vi.fn();
  const ground = createGround({ db: fake.db, inventory: service, ttlMinutes: config.groundTtlMinutes, onCreate, onUpdate, onRemove });
  const world = {
    dimension: (id: number) => dimensions.get(id),
    ground, position: (id: number) => players.get(id)?.getPosition(),
    nearbyPlayers: () => players.all().map(p => ({ id: p.id, name: p.name, position: p.getPosition() })),
    notice, t: (id: number, key: string, params?: Record<string, string | number>) =>
      i18n.t(players.get(id)?.locale ?? 'en', key, params),
  };
  return { dimensions, onCreate, onUpdate, onRemove, config, positions, world, ground, notice, ...fake, players, emitter, service, api, a, b, player, catalog, kick, extensions };
}

