import {
  getCyberRP,
  type CyberRPCoreHandle,
  type CyberRPServerApi,
  type MenuDef,
  type RPPlayer,
} from '@cyberrp/sdk/server';
import { z } from 'zod';

z.config({ jitless: true });

/**
 * Headless integration probe: exercises the SDK against the real core and
 * prints `PROBE ok <check>` / `PROBE fail <check>` lines that run.mjs follows.
 */

interface ProbeMp {
  events: {
    on(event: string, handler: (...args: any[]) => void): void;
    emit(event: string, ...args: any[]): void;
  };
  resources: { restart(name: string): void };
  commands: {
    add(name: string, handler: (source: { id: number } | undefined, args: string[]) => void): void;
  };
}

const mp = (globalThis as unknown as { mp: ProbeMp }).mp;
const ok = (check: string, detail = '') =>
  console.log(`PROBE ok ${check}${detail ? ` (${detail})` : ''}`);
const fail = (check: string, err?: unknown) =>
  console.log(`PROBE fail ${check}: ${(err as { message?: string } | undefined)?.message ?? String(err ?? '')}`);
// The runtime does not keep Error subclass prototypes, so `instanceof` is
// unreliable here: match on the name the SDK sets.
const isError = (err: unknown, name: string) =>
  (err as { name?: unknown } | undefined)?.name === name;
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const throws = (fn: () => unknown) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};
const rejects = (p: Promise<unknown>) => p.then(() => false, () => true);

const probeExtension = {
  name: 'probe',
  migrations: [
    {
      version: 1,
      name: 'create probe',
      sql: 'CREATE TABLE probe(character_id INT PRIMARY KEY, n INT)',
    },
  ],
  load: async () => null,
  save: async () => {},
};

let api: CyberRPServerApi | undefined;
let starts = 0;
let held: RPPlayer[] = [];

/** A raw handle straight from the core, bypassing the SDK facade. */
function rawHandle(): CyberRPCoreHandle | undefined {
  let handle: CyberRPCoreHandle | undefined;
  mp.events.emit('cyberrp:handshake', 1, 'probe-check', (r: { ok: boolean; handle?: CyberRPCoreHandle }) => {
    if (r.ok) handle = r.handle;
  });
  return handle;
}

/** Lot 9, in game: `rpuitest` in F8 walks through every ui piece; each result goes to the server log. */
const PROBE_CATEGORY = { fr: 'Sonde', en: 'Probe' };
const uiLog = (what: string, value: unknown) => console.log(`PROBE ui ${what}: ${JSON.stringify(value)}`);

const uiTestMenu: MenuDef = {
  title: { fr: 'Sonde serveur', en: 'Server probe' },
  subtitle: 'rpuitest',
  items: [
    {
      kind: 'button',
      id: 'buy',
      label: { fr: 'Acheter', en: 'Buy' },
      right: '200 €$',
      description: { fr: 'Un bouton avec une valeur à droite.', en: 'A button with a value on the right.' },
    },
    {
      kind: 'submenu',
      id: 'more',
      label: { fr: 'Sous-menu', en: 'Sub-menu' },
      menu: {
        title: { fr: 'Sous-menu', en: 'Sub-menu' },
        items: [{ kind: 'button', id: 'deep', label: { fr: 'Bouton profond', en: 'Deep button' } }],
      },
    },
    { kind: 'toggle', id: 'lights', label: { fr: 'Phares', en: 'Lights' }, value: true },
    {
      kind: 'choice',
      id: 'paint',
      label: { fr: 'Peinture', en: 'Paint' },
      value: 'red',
      options: [
        { value: 'red', label: { fr: 'Rouge', en: 'Red' } },
        { value: 'black', label: { fr: 'Noir', en: 'Black' } },
      ],
    },
    { kind: 'number', id: 'fuel', label: { fr: 'Carburant', en: 'Fuel' }, min: 0, max: 100, step: 10, value: 50 },
    { kind: 'text', id: 'plate', label: { fr: 'Plaque', en: 'Plate' }, max: 10, value: '' },
    { kind: 'button', id: 'locked', label: { fr: 'Indisponible', en: 'Unavailable' }, disabled: true },
  ],
};

async function uiTest(cyberrp: CyberRPServerApi, playerId: number): Promise<void> {
  const tones = ['info', 'success', 'warning', 'error'] as const;
  for (const tone of tones) {
    cyberrp.ui.notify(playerId, {
      title: { fr: 'Sonde serveur', en: 'Server probe' },
      text: { fr: `Notification ${tone}`, en: `${tone} notification` },
      tone,
    });
  }
  uiLog('server notify', tones);
  uiLog('server menu', await cyberrp.ui.menu.open(playerId, uiTestMenu));
  uiLog('server input', await cyberrp.ui.input(playerId, { title: 'Sonde', label: { fr: 'Ton nom', en: 'Your name' }, max: 20 }));
  uiLog('server confirm', await cyberrp.ui.confirm(playerId, { title: 'Sonde', text: { fr: 'Continuer ?', en: 'Go on?' } }));
  // then the client part (its menus, help and the probe:hello action), which logs on the client
  uiLog('client part', await cyberrp.callbacks.call(playerId, 'uitest'));
}

mp.commands.add('rpuitest', (source) => {
  const id = source?.id;
  if (!id || !api) return console.log('PROBE ui rpuitest: in game, with cyberrp up');
  const cyberrp = api;
  void uiTest(cyberrp, id).catch((err) => console.log(`PROBE ui rpuitest failed: ${String(err)}`));
});

async function firstStart(cyberrp: CyberRPServerApi): Promise<void> {
  cyberrp.i18n.register('probe', { fr: { hello: 'Salut' }, en: { hello: 'Hello' } });
  try {
    // a server action, without a key until the player gives it one (Escape › Raccourcis)
    cyberrp.keys.register(
      { id: 'ping', label: { fr: 'Sonde : ping serveur', en: 'Probe: server ping' }, category: PROBE_CATEGORY, defaultKey: null },
      (player) => cyberrp.ui.notify(player, { text: 'pong', tone: 'success' }),
    );
    ok('keys');
  } catch (err) {
    fail('keys', err);
  }
  try {
    cyberrp.creation.registerStep({
      id: 'probe',
      order: 50,
      title: 'probe.hello',
      schema: z.object({}),
      start: () => {},
    });
    ok('step');
  } catch (err) {
    fail('step', err);
  }
  try {
    await cyberrp.extensions.register(probeExtension);
    ok('extension');
  } catch (err) {
    fail('extension', err);
  }
  try {
    const rows = await cyberrp.db.query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
      ['probe'],
    );
    const versions = await cyberrp.db.query<{ n: number }>(
      'SELECT COUNT(*) AS n FROM cyberrp_migrations WHERE resource = ?',
      ['cyberrp'],
    );
    if (Number(rows[0]?.n) === 1 && Number(versions[0]?.n) > 0) ok('migrations');
    else fail('migrations', `probe table count ${rows[0]?.n}, core versions ${versions[0]?.n}`);
  } catch (err) {
    fail('migrations', err);
  }

  // Wrapped handles from this core generation; they must go stale on restart.
  held = cyberrp.players.all();
  // Registered after the SDK's own listener, so this runs once it has dropped.
  mp.events.on('cyberrp:stopping', () => {
    try {
      cyberrp.players.all();
      fail('stale', 'players.all() still answered after cyberrp:stopping');
      return;
    } catch (err) {
      if (!isError(err, 'CyberRPUnavailable')) return fail('stale', err);
    }
    for (const p of held) {
      try {
        void p.name;
        return fail('stale', `player ${p.id} handle still usable`);
      } catch (err) {
        if (!isError(err, 'CyberRPStaleHandle')) return fail('stale', err);
      }
    }
    ok('stale', `${held.length} held players`);
  });

  setTimeout(() => {
    console.log('PROBE restarting cyberrp');
    mp.resources.restart('cyberrp');
  }, 1000);
}

async function afterRestart(): Promise<void> {
  // Our started listener predates the SDK's: let it reconnect and replay first.
  await delay(2000);
  let stage = 'handshake';
  try {
    const handle = rawHandle();
    if (!handle) return fail('replayed', 'no handshake reply after restart');
    stage = 'i18n';
    if (handle.api.i18n.t(0, 'probe.hello') !== 'Salut') {
      return fail('replayed', 'translations missing');
    }
    stage = 'forOwner';
    const check = handle.forOwner('probe-check');
    // An error thrown across resources reaches us as a bare "Error in call."
    // (its message is lost), so a duplicate is told apart from any other
    // failure by a control: a fresh id must register, the replayed one must not.
    const step = (id: string) => ({ id, order: 60, title: 'x', schema: z.object({}), start: () => {} });
    stage = 'step control';
    check.creation.registerStep(step('probe-control'));
    stage = 'step';
    if (!throws(() => check.creation.registerStep(step('probe')))) {
      return fail('replayed', 'creation step missing');
    }
    stage = 'extension control';
    await check.extensions.register({ ...probeExtension, name: 'probe-control', migrations: [] });
    stage = 'extension';
    if (!(await rejects(check.extensions.register({ ...probeExtension, migrations: [] })))) {
      return fail('replayed', 'extension missing');
    }
    stage = 'keys control';
    const own = handle.forOwner('cyberrp-sdk-probe');
    const action = (id: string) => ({ id: `cyberrp-sdk-probe:${id}`, label: 'x', category: 'general', defaultKey: null });
    own.keys.register(action('control'), () => {})();
    stage = 'keys';
    if (!throws(() => own.keys.register(action('ping'), () => {}))) {
      return fail('replayed', 'key action missing');
    }
    stage = 'facade';
    // The facade answers again on the new generation.
    api?.players.all();
    ok('replayed');
  } catch (err) {
    fail('replayed', `${stage}: ${String(err)}`);
  }
}

function onStarted(): void {
  starts += 1;
  if (starts === 1) {
    try {
      api = getCyberRP();
    } catch (err) {
      return fail('connect', err);
    }
    void firstStart(api);
  } else if (starts === 2) {
    void afterRestart();
  }
}

mp.events.on('cyberrp:started', onStarted);
try {
  // The core may already be up (it starts asynchronously, before or after us).
  api = getCyberRP();
  starts = 1;
  void firstStart(api);
} catch (err) {
  if (!isError(err, 'CyberRPUnavailable')) fail('connect', err);
  else console.log('PROBE waiting for cyberrp:started');
}
