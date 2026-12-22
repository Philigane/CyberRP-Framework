import './zod-setup';
import { describeError } from '@cyberrp/sdk/describe-error';
import type { LoadingTicket } from '@cyberrp/sdk/types';
import { getCyberRP } from '@cyberrp/sdk/client';
import catalog from '../../cyberrp-appearance.config.json';
import { catalogRecords, checkCatalog } from './catalog-check';
import { createClinicSession } from './clinic-session';
import { createClinicPuppet, regions } from './game/clinic-puppet';
import { fittingParts, fittingRecords, hasFittingRecipe } from './game/puppet-wardrobe';
import { AppearanceEditor } from './game/appearance-editor';
import { installHeadSync } from './game/head-sync';
import { readBodySex } from './game/body';
import { applyBodySex, gameBodySexIo, requestBodySex } from './game/body-sex';
import { bodySexProbe, registerBodySexSpike } from './game/body-sex-spike';
import { registerPuppetSpike } from './game/puppet-spike';
import { createOptionsPort } from './game/options-port';
import { hideNativeEditorUi } from './game/native-ui';
import { localizedGarmentName } from './game/garment-name';
import { muteSfx } from './game/mute-sfx';
import { Wardrobe } from './game/wardrobe';
import { createGameWorldReady } from './game/world-ready';
import { mp } from './game/mp';
import { createRestore } from './restore';
import { browser } from './rpc/browser';
import { buildClientRouter, r } from './rpc/router';
import { server } from './rpc/server';
import { createScreens } from './screens';
import { createWardrobeSession } from './wardrobe-session';

const PAGE_RESOURCE = 'cyberrp-appearance';

const log = (message: string, error?: unknown) => {
  if (error === undefined) console.log(message);
  else console.error(`${message}: ${describeError(error)}`);
};
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
/**
 * Runs a call whose promise nobody awaits and logs its failure by name: an
 * unobserved rejection only shows as a bare runtime line without the cause.
 */
const guard = (name: string, run: () => unknown): void => {
  try {
    const result = run();
    if (result instanceof Promise) {
      result.catch((error) => log(`CyberRP appearance: ${name} failed`, error));
    }
  } catch (error) {
    log(`CyberRP appearance: ${name} failed`, error);
  }
};

const screens = createScreens(
  mp,
  {
    editorState: (state) => browser.appearance.ui.editorState.trigger(state),
    wardrobeState: (state) =>
      browser.appearance.ui.wardrobeState.trigger(state),
    error: (input) => browser.appearance.ui.error.trigger(input),
    cover: (input) => browser.appearance.ui.cover.trigger(input),
    hide: () => browser.appearance.ui.hide.trigger(),
  },
  log,
);

const world = createGameWorldReady();
const editor = new AppearanceEditor();
// The native editor hooks are installed once the game scripts are loaded.
mp.game.onInit(() => editor.install());

// Workstream D — the `bodysex` console command, the instrumented trigger of
// the body sex spike. It is a developer tool: it stays until the sex choice
// is in the creation flow.
// Spike E0 — the `puppet` console command: a ped dressed with copies of V's components.
registerPuppetSpike({ commands: mp.commands, log });
registerBodySexSpike({
  commands: mp.commands,
  editor,
  request: (sex) => requestBodySex(sex),
  applyNow: (sex) => applyBodySex(sex, gameBodySexIo()),
  probe: () => bodySexProbe(editor.isOpen()),
  log,
});
const options = createOptionsPort();

const wardrobe = new Wardrobe();
// Once the game scripts are loaded, the catalog garments the game does not know are logged.
mp.game.onInit(() =>
  guard('checkCatalog', () =>
    checkCatalog(catalogRecords(catalog, fittingRecords()), (r) => wardrobe.isKnown(r), log),
  ),
);

function transitionCover(title: string, detail: string) {
  let ticket: LoadingTicket | undefined;
  let fallback = false;
  return (on: boolean, locale?: string) => {
    if (on) {
      if (ticket || fallback) return;
      try {
        ticket = getCyberRP().loading.begin({ title, detail });
      } catch {
        fallback = true;
        screens.cover(true, locale);
      }
    } else {
      ticket?.end();
      ticket = undefined;
      if (fallback) {
        fallback = false;
        screens.cover(false);
      }
    }
  };
}

const clinicCover = transitionCover('loading.editor', 'loading.editorDetail');
const restoreCover = transitionCover('loading.restore', 'loading.restoreDetail');
const clinicPuppet = createClinicPuppet(log, clinicCover);
const editorSession = createClinicSession(clinicPuppet, {
  ui: screens,
  server: {
    submitAppearance: (input) => server.appearance.submitAppearance.call(input),
    back: () => server.appearance.back.call(),
    updateDraft: (list) =>
      guard('updateDraft', () =>
        server.appearance.updateDraft.call({ options: list }),
      ),
    setBodySex: (sex, options) => server.appearance.setBodySex.call({ sex, ...(options ? { options } : {}) }),
  },
  log,
});

const wardrobeSession = createWardrobeSession({
  async render({ appearance, location }, records) {
    if (!appearance) throw new Error('confirmed appearance missing for wardrobe');
    const { sex, options } = appearance;
    const choices = new Map(options.map(({ name, index }) => [name, index]));
    const morphs = new Map<string, string>();
    for (const { name, index } of options) {
      const morph = regions(sex)[name]?.[index];
      if (morph) morphs.set(name, morph);
    }
    const garments = records.map((record) => ({ record, parts: fittingParts(record, sex) }));
    await clinicPuppet.open(sex, choices, morphs, location, garments);
    return clinicPuppet.fittedGarments();
  },
  ui: screens,
  server: {
    submitOutfit: (input) => server.appearance.submitOutfit.call(input),
    back: () => server.appearance.back.call(),
    updateDraft: (garments) =>
      guard('updateDraft', () =>
        server.appearance.updateDraft.call({ garments }),
      ),
  },
  nameOf: localizedGarmentName,
  wait,
  log,
});

// Invalidate completions from a previous connection, even when it used the same character.
let restoreGeneration = 0;
const restore = createRestore({
  readSex: () => {
    try {
      const puppet = mp.game.GetPlayer();
      if (!puppet) return undefined;
      const gender = String(puppet.GetGender?.());
      if (gender === 'Male' || gender === 'Female') return gender === 'Male' ? 'male' : 'female';
      return readBodySex();
    } catch {
      return undefined;
    }
  },
  editor,
  options,
  muteSfx: () => muteSfx(),
  hideNativeUi: hideNativeEditorUi,
  world,
  cover: restoreCover,
  tracePosition: (stage) => {
    try {
      const p = mp.game.GetPlayer()?.GetWorldPosition();
      const position = p ? [p.x, p.y, p.z].map((value) => value.toFixed(3)).join(' ') : 'unavailable';
      log(`CyberRP appearance: spawn probe ${stage} | ${position}`);
    } catch (error) {
      log(`CyberRP appearance: spawn probe ${stage} | position unavailable`, error);
    }
  },
  wait,
  log,
});

// Registered synchronously while the script loads: the runtime only delivers
// events to listeners present by then.
r.apply(
  buildClientRouter({
    openEditor: (payload) => guard('openEditor', () => editorSession.open(payload)),
    closeEditor: (keepPuppet) => editorSession.close(keepPuppet),
    openWardrobe: (payload) => guard('openWardrobe', () => {
      // Records without a recipe are not offered: the copies of a look the
      // garment catalog folds into one record, or a garment it could not fit.
      const garments = payload.garments.filter(({ record }) => hasFittingRecipe(record));
      const skipped = payload.garments.length - garments.length;
      if (skipped > 0) {
        log(`CyberRP appearance: wardrobe offers ${garments.length} garments, ${skipped} without a puppet fitting recipe are left out`);
      }
      if (!clinicPuppet.subject() && payload.appearance) clinicCover(true, payload.locale);
      return wardrobeSession.open({ ...payload, garments });
    }),
    closeWardrobe: ({ keepPuppet, enteringWorld }) => {
      wardrobeSession.close();
      if (!keepPuppet) clinicPuppet.close({ returnToOrigin: !enteringWorld });
    },
    restore: (payload) => guard('restore', async () => {
      if (restore.isRunning()) return;
      const generation = restoreGeneration;
      try {
        await restore.restore(payload);
      } finally {
        if (generation === restoreGeneration) {
          const character = getCyberRP().player;
          if (character) mp.events.emit('cyberrp:appearanceRestored', character.characterId);
        }
      }
    }),
    ui: {
      change: (input) => editorSession.change(input),
      random: () => editorSession.random(),
      reset: () => editorSession.reset(),
      validate: () => guard('validate', () => editorSession.validate()),
      retry: () => guard('retry', () =>
        wardrobeSession.isOpen() ? wardrobeSession.retry() : editorSession.retry()),
      setBodySex: (input) =>
        guard('setBodySex', () => editorSession.setBodySex(input.sex)),
      tryOn: (record) =>
        guard('tryOn', () => {
          log(`CyberRP appearance: rpc ui.tryOn received, record ${record}`);
          return wardrobeSession.tryOn(record);
        }),
      choose: (input) =>
        guard('choose', () => {
          log(
            `CyberRP appearance: rpc ui.choose received, record ${input.record ?? 'none'} in area ${input.area}`,
          );
          return wardrobeSession.choose(input);
        }),
      validateOutfit: () =>
        guard('validateOutfit', () => wardrobeSession.validateOutfit()),
      back: () =>
        editorSession.isOpen()
          ? guard('back', () => editorSession.back())
          : wardrobeSession.back(),
      camera: (input) =>
        guard('camera', () => clinicPuppet.camera(input)),
    },
  }),
);

// `domReady` reaches every resource with the name of the one whose page is ready.
setInterval(() => screens.checkCursor(), 250);
mp.events.onCef('appearance:lighting', (value: number) =>
  guard('clinic lighting', () => clinicPuppet.lighting(value)));
mp.events.onCef('appearance:refocus', () => screens.restoreCursor());
mp.events.onCef('domReady', (resource: string) => {
  if (resource === PAGE_RESOURCE) screens.onPageReady();
});

installHeadSync(
  mp,
  () => world.state() === 'Hidden',
  () => editor.isOpen() || editorSession.isOpen() || wardrobeSession.isOpen() || !!clinicPuppet.subject(),
  readBodySex,
  log,
);

// Release the creation preview when the active character changes.
let attached = false;
function disposePreview(returnToOrigin: boolean) {
  const wardrobeOpen = wardrobeSession.isOpen();
  editorSession.dispose();
  wardrobeSession.dispose();
  if (wardrobeOpen || clinicPuppet.subject()) clinicPuppet.close({ returnToOrigin });
}
function attachToCore(): void {
  if (attached) return;
  try {
    const cyberrp = getCyberRP();
    cyberrp.on('playerLoaded', () => disposePreview(false));
    cyberrp.on('playerDropped', () => {
      restoreGeneration++;
      disposePreview(true);
    });
    attached = true;
  } catch (error) {
    // The core is not started yet: `cyberrp:started` calls this again.
    log('CyberRP appearance: the core is not available yet', error);
  }
}
attachToCore();
mp.events.on('cyberrp:started', attachToCore);
