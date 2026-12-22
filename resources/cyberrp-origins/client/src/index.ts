import './zod-setup';
import { describeError } from '@cyberrp/sdk/describe-error';
import { getCyberRP } from '@cyberrp/sdk/client';
import { createGameWorldReady } from '../../../cyberrp-appearance/client/src/game/world-ready';
import { localizedGarmentName } from '../../../cyberrp-appearance/client/src/game/garment-name';
import { mp } from './mp';
import { browser } from './rpc/browser';
import { buildClientRouter, r } from './rpc/router';
import { createOriginScreens } from './screens';
import { server } from './rpc/server';

const PAGE_RESOURCE = 'cyberrp-origins';

const log = (message: string, error?: unknown) => {
  if (error === undefined) console.log(message);
  else console.error(`${message}: ${describeError(error)}`);
};

const screens = createOriginScreens(
  mp,
  {
    show: (payload) => browser.origins.show.trigger(payload),
    hide: () => browser.origins.hide.trigger(),
  },
  log,
);

// Registered synchronously while the script loads: the runtime only delivers
// events to listeners present by then.
r.apply(
  buildClientRouter({
    show: (payload) => screens.show({
      ...payload,
      origins: payload.origins.map((origin) => ({
        ...origin,
        ...(origin.wardrobe ? { wardrobe: origin.wardrobe.map(localizedGarmentName) } : {}),
      })),
    }),
    hide: () => screens.hide(),
  }),
);

// `domReady` reaches every resource with the name of the one whose page is ready.
mp.events.onCef('domReady', (resource: string) => {
  if (resource === PAGE_RESOURCE) screens.onPageReady();
});

const world = createGameWorldReady();
let attached = false;
function attachToCore() {
  if (attached) return;
  try {
    const core = getCyberRP();
    const deliver = async (characterId: number) => {
      const ready = await world.wait();
      if (!ready.player || core.player?.characterId !== characterId) return;
      const starter = await server.origins.claimStarter.call({ characterId });
      if (!starter || core.player?.characterId !== characterId) return;
      if (starter.money) mp.game.AddToInventory('Items.money', starter.money);
      for (const item of starter.items) mp.game.AddToInventory(item.record, item.quantity);
    };
    const onLoaded = ({ characterId }: { characterId: number }) => {
      void deliver(characterId).catch((error) => log('CyberRP origins: starter delivery failed', error));
    };
    core.on('playerLoaded', onLoaded);
    if (core.player) onLoaded(core.player);
    attached = true;
  } catch (error) {
    log('CyberRP origins: the core is not available yet', error);
  }
}
attachToCore();
mp.events.on('cyberrp:started', attachToCore);
