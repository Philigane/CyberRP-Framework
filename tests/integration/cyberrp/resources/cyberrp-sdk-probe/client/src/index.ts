import { type CyberRPClientApi, getCyberRP } from '@cyberrp/sdk/client';

/**
 * Lot 9, in game: the client part of `rpuitest` (the server calls the
 * `uitest` callback once its own menus are answered). Every result goes to
 * the client log as `PROBE ui …`.
 */

interface ProbeClientMp {
  events: { on(event: string, handler: (...args: any[]) => void): void };
}

const mp = (globalThis as unknown as { mp: ProbeClientMp }).mp;
const PROBE_CATEGORY = { fr: 'Sonde', en: 'Probe' };
const log = (what: string, value?: unknown) =>
  console.log(
    `PROBE ui ${what}${value === undefined ? '' : `: ${JSON.stringify(value)}`}`,
  );
const isError = (err: unknown, name: string) =>
  (err as { name?: unknown } | undefined)?.name === name;

async function uiTest(cyberrp: CyberRPClientApi): Promise<void> {
  const tones = ['info', 'success', 'warning', 'error'] as const;
  for (const tone of tones)
    cyberrp.ui.notify({
      title: { fr: 'Sonde client', en: 'Client probe' },
      text: { fr: `Notification ${tone}`, en: `${tone} notification` },
      tone,
    });
  log('client notify', tones);
  log('client key of hello', cyberrp.keys.keyOf('hello'));
  cyberrp.ui.help.show('hello', {
    action: 'hello',
    text: { fr: 'Saluer', en: 'Greet' },
  });
  setTimeout(() => cyberrp.ui.help.hide('hello'), 20_000);
  await new Promise<void>((done) => {
    const menu = cyberrp.ui.menu.open(
      {
        title: { fr: 'Sonde client', en: 'Client probe' },
        items: [
          { kind: 'button', id: 'ok', label: 'OK' },
          {
            kind: 'toggle',
            id: 'flag',
            label: { fr: 'Option', en: 'Option' },
            value: false,
          },
          {
            kind: 'submenu',
            id: 'more',
            label: { fr: 'Sous-menu', en: 'Sub-menu' },
            menu: {
              title: { fr: 'Sous-menu', en: 'Sub-menu' },
              items: [{ kind: 'button', id: 'deep', label: 'Deep' }],
            },
          },
        ],
      },
      {
        onSelect(item, values) {
          log('client menu select', { item, values });
          menu.close();
        },
        onChange(item, values) {
          log('client menu change', { item, values });
        },
        onClose() {
          log('client menu closed');
          done();
        },
      },
    );
  });
  log(
    'client input',
    await cyberrp.ui.input({
      title: 'Sonde',
      label: { fr: 'Un nombre', en: 'A number' },
      numeric: true,
    }),
  );
  log(
    'client confirm',
    await cyberrp.ui.confirm({
      title: 'Sonde',
      text: { fr: 'Terminer ?', en: 'Finish?' },
    }),
  );
}

/** false while cyberrp is not up */
function connect(): boolean {
  let cyberrp: CyberRPClientApi;
  try {
    cyberrp = getCyberRP();
  } catch (err) {
    if (!isError(err, 'CyberRPUnavailable')) log('connect failed', String(err));
    return false;
  }
  // registered once: the SDK registers them again when cyberrp restarts
  try {
    cyberrp.keys.register({
      id: 'hello',
      label: { fr: 'Sonde : saluer', en: 'Probe: greet' },
      category: PROBE_CATEGORY,
      defaultKey: 'IK_G',
      onPress: () => {
        cyberrp.ui.notify({ text: { fr: 'Salut !', en: 'Hello!' } });
        log('hello pressed', cyberrp.keys.keyOf('hello'));
      },
    });
    cyberrp.callbacks.register('uitest', () => {
      void uiTest(cyberrp).catch((err) =>
        log('client part failed', String(err)),
      );
      return 'started';
    });
    log('client ready');
  } catch (err) {
    log('client setup failed', String(err));
  }
  return true;
}

let connected = false;
const start = () => {
  if (!connected) connected = connect();
};
// The core may start before or after this resource.
mp.events.on('cyberrp:started', start);
start();
