import { pickText } from '@cyberrp/sdk/i18n';
import './zod-setup';
import { RpcRouter } from '@cybermp/rpc-router/server';
import type { RpcServerContext } from '@cybermp/rpc-server';
import { getCyberRP } from '@cyberrp/sdk/server';
import { loadOriginConfig } from './config';
import { claimStarter, createOriginExtension, createStarterExtension, type StarterGrant } from './origin-extension';
import type { MpVehicle } from '@cybermp/server-types';
import { migrateLegacyOrigins } from './legacy-origins';
import { createOriginStep, OriginSessions, type OriginView } from './origin-step';
import { mp } from './mp';
import { client } from './rpc/client';
import { createOriginHandlers } from './rpc/handlers';
import { rpc } from './rpc/rpc';
import { buildRouter } from './rpc/router';
import { startWhenCoreReady } from './start-when-ready';
import { loadAppearanceConfig } from '../../../cyberrp-appearance/server/src/config';
import { garmentsFor, restriction } from '../../../cyberrp-appearance/server/src/rules';

const log = (message: string) => console.log(message);

async function main(cyberrp: ReturnType<typeof getCyberRP>): Promise<void> {
  const config = loadOriginConfig(
    JSON.parse(mp.resources.loadFile('cyberrp-origins', 'cyberrp-origins.config.json')),
  );
  const sessions = new OriginSessions();
  const appearance = loadAppearanceConfig(
    JSON.parse(mp.resources.loadFile('cyberrp-appearance', 'cyberrp-appearance.config.json')),
  );

  const view: OriginView = {
    show: (id, payload) => client.origins.show.trigger(id, payload),
    hide: (id) => client.origins.hide.trigger(id),
  };

  const vehicles = new Map<number, MpVehicle[]>();
  const releaseVehicles = (id: number) => {
    const owned = vehicles.get(id) ?? [];
    vehicles.delete(id);
    for (const vehicle of owned) {
      try {
        vehicle.destroy();
      } catch (error) {
        console.error('CyberRP origins: could not remove starter vehicle', error);
      }
    }
  };
  cyberrp.on('playerDropped', ({ playerId }) => releaseVehicles(playerId));
  mp.events.on('resourceStop', () => {
    for (const id of vehicles.keys()) releaseVehicles(id);
  });

  const r = new RpcRouter<RpcServerContext>(rpc);
  r.apply(buildRouter(r, createOriginHandlers({ config, sessions }), async (native, characterId) => {
    const id = native.id;
    const player = cyberrp.players.get(id);
    const grant = player?.ext.originStarter as StarterGrant | null | undefined;
    if (!player || player.character.id !== characterId || !player.isValid() || !grant) return null;

    if (!vehicles.has(id)) {
      const spawned: MpVehicle[] = [];
      const spawn = config.origins.find(({ id }) => id === player.ext.origin)?.spawn;
      const [x, y, z] = spawn ? [spawn.x, spawn.y, spawn.z] : native.position;
      const yaw = spawn?.yaw ?? native.yaw;
      const theta = yaw * Math.PI / 180;
      for (const [index, vehicle] of grant.vehicles.entries()) {
        const distance = 5 + index * 4;
        try {
          spawned.push(mp.vehicles.create({
            model: mp.hashes.tweakdbid('Vehicle.' + vehicle.record),
            appearance: mp.hashes.cname(vehicle.appearance),
            position: [x + Math.cos(theta) * distance, y + Math.sin(theta) * distance, z],
            dimension: native.dimension,
            yaw,
          }));
        } catch (error) {
          console.error('CyberRP origins: could not spawn ' + vehicle.record, error);
        }
      }
      vehicles.set(id, spawned);
    }
    if (!await claimStarter(characterId, cyberrp.db)) return null;
    return { money: grant.money, items: grant.items };
  }));

  cyberrp.i18n.loadFiles('origins');
  await cyberrp.extensions.register(createOriginExtension({ config, log }) as never);
  await migrateLegacyOrigins(cyberrp.db);
  await cyberrp.extensions.register(createStarterExtension() as never);
  cyberrp.creation.registerStep(createOriginStep({
    config,
    view,
    sessions,
    defaultLocale: () => cyberrp.i18n.defaultLocale(),
    texts: (locale) => cyberrp.i18n.uiTexts(locale),
    appearanceSummary: (id, locale) => {
      const restrictions = appearance.options.flatMap((option) => {
        const { removed, blocked } = restriction(appearance, option, id);
        return removed || blocked.length
          ? [{ name: pickText(option.label, locale, cyberrp.i18n.defaultLocale()), values: removed ? [] : blocked.map((value) => value + 1) }]
          : [];
      });
      const wardrobe = Object.hasOwn(appearance.outfits, id)
        ? garmentsFor(appearance, id).map(({ record }) => record)
        : undefined;
      return { restrictions, ...(wardrobe ? { wardrobe } : {}) };
    },
  }) as never);
  log('CyberRP origins: creation step and starter grants ready');
}

startWhenCoreReady({
  getCore: getCyberRP,
  onStarted: (handler) => mp.events.on('cyberrp:started', handler),
  start: main,
  logError: (message) => console.error(`CyberRP origins: failed to start: ${message}`),
});
