import './zod-setup';
import { RpcRouter } from '@cybermp/rpc-router/server';
import type { RpcServerContext } from '@cybermp/rpc-server';
import { getCyberRP } from '@cyberrp/sdk/server';
import { createAppearanceExtension } from './appearance-extension';
import { type AppearanceView, createAppearanceStep } from './appearance-step';
import { loadAppearanceConfig } from './config';
import { setPageTexts } from './page-texts';
import { mp } from './mp';
import { createOutfitStep } from './outfit-step';
import { registerRestore } from './restore';
import { client } from './rpc/client';
import { createAppearanceHandlers } from './rpc/handlers';
import { rpc } from './rpc/rpc';
import { buildRouter } from './rpc/router';
import { CreationSessions } from './sessions';
import { startWhenCoreReady } from './start-when-ready';

const log = (message: string) => console.log(message);

let probeCharacterId: number | undefined;
if (globalThis.process?.env.NODE_ENV === 'development') {
  mp.commands.add('rp_probe_skip_restore', (source, [value, ...extra]) => {
    if (source?.id) return;
    const id = Number(value);
    if (extra.length || !/^\d+$/.test(value ?? '') || !Number.isSafeInteger(id) || id < 1) {
      log(`CyberRP appearance: rp_probe_skip_restore <character id> | armed: ${probeCharacterId ?? 'none'}`);
      return;
    }
    probeCharacterId = id;
    log(`CyberRP appearance: spawn probe armed for character ${id}, next restore only`);
  });
}

async function main(cyberrp: ReturnType<typeof getCyberRP>): Promise<void> {
  const config = loadAppearanceConfig(
    JSON.parse(mp.resources.loadFile('cyberrp-appearance', 'cyberrp-appearance.config.json')),
  );
  const sessions = new CreationSessions();

  const view: AppearanceView = {
    openEditor: (id, payload) => client.appearance.openEditor.trigger(id, payload),
    closeEditor: (id, keepPuppet) => client.appearance.closeEditor.trigger(id, { keepPuppet }),
    openWardrobe: (id, payload) => client.appearance.openWardrobe.trigger(id, payload as never),
    closeWardrobe: (id, payload) => client.appearance.closeWardrobe.trigger(id, payload),
    restore: (id, payload) => client.appearance.restore.trigger(id, payload),
  };

  const r = new RpcRouter<RpcServerContext>(rpc);
  r.apply(
    buildRouter(
      r,
      createAppearanceHandlers({ config, sessions, view }),
    ),
  );

  cyberrp.i18n.loadFiles('appearance');
  setPageTexts((locale) => ({
    texts: cyberrp.i18n.uiTexts(locale),
    defaultLocale: cyberrp.i18n.defaultLocale(),
  }));
  cyberrp.creation.registerStep(createAppearanceStep({ config, view, sessions, log }) as never);
  cyberrp.creation.registerStep(createOutfitStep({ config, view, sessions, log, inventory: cyberrp.inventory }) as never);
  await cyberrp.extensions.register(createAppearanceExtension() as never);
  const stopRestore = registerRestore(cyberrp, view, log, (characterId) => {
    if (probeCharacterId !== characterId) return false;
    probeCharacterId = undefined;
    return true;
  });
  mp.events.on('resourceStop', stopRestore);
}

startWhenCoreReady({
  getCore: getCyberRP,
  onStarted: (handler) => mp.events.on('cyberrp:started', handler),
  start: main,
  logError: (message) => console.error(`CyberRP appearance: failed to start: ${message}`),
});
