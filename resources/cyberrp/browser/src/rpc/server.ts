import { MpEnv } from '@cybermp/rpc-browser';
import {
  createRouterClient,
  type RouterClient,
} from '@cybermp/rpc-router/client';
import type { ServerRouter } from '../../../server/src/rpc/router';
import type { AdminAction } from '../../../server/src/admin/commands';
import type { AdminPlace, BankAction, BankResult, PlacesAction, PlacesResult, ToolAction } from '../../../shared/admin-tools';
import { itpDefaults } from '../../../shared/itp-settings';
import { IS_MP_MOCKED } from '../mp';
import { ui } from '../store/ui';
import { rpc } from './rpc';

type BrowserToServer = RouterClient<ServerRouter, MpEnv.BROWSER, MpEnv.SERVER>;


const dropPointModel = ['base', 'gameplay', 'devices', 'drop_points', 'drop_point.ent'].join(String.fromCharCode(92));

function bankMock(action: BankAction): BankResult {
  const machines = [
    { id: 'dp:0', source: 'drop_point' as const, role: 'atm' as const, enabled: true, model: dropPointModel, x: 1, y: 2, z: 3, dimension: 0, distance: 12.5 },
    { id: 'pl:1', source: 'placed' as const, role: 'counter' as const, enabled: true, model: dropPointModel, x: 4, y: 5, z: 6, dimension: 0, distance: 40 },
  ];
  const account = { number: 'MB-1234-5678', kind: 'personal' as const, label: null, balance: 1250, closed: false, holders: [{ id: 5, name: 'Judy Alvarez' }] };
  if (action.action === 'bank.machines.list' || action.action.startsWith('bank.machines.')) return { ok: true, machines };
  if (action.action === 'bank.characters.find') return { ok: true, characters: [{ id: 5, name: 'Judy Alvarez' }] };
  if (action.action === 'bank.accounts.find') return { ok: true, accounts: [account] };
  if (action.action === 'bank.accounts.history') return { ok: true, more: false, history: [{ id: 1, at: new Date().toISOString(), kind: 'admin_credit', amount: 100, balanceAfter: 1250, counterpart: null, reason: 'test' }] };
  return { ok: true, balance: 1250, number: 'MB-1234-5678' };
}
const mockPlaces: AdminPlace[] = [{ id: 1, name: 'Afterlife', position: { x: -1450, y: 1010, z: 20 }, author: 'V' }];
function placesMock(action: PlacesAction): PlacesResult {
  if (action.action === 'save') mockPlaces.push({ id: Math.max(0, ...mockPlaces.map((p) => p.id)) + 1, name: action.name, position: { x: 0, y: 0, z: 0 }, author: 'V' });
  if (action.action === 'remove') {
    const index = mockPlaces.findIndex((p) => p.id === action.id);
    if (index < 0) return { ok: false, reason: 'notFound' };
    mockPlaces.splice(index, 1);
  }
  return { ok: true, places: [...mockPlaces] };
}
/**
 * In the dev server there is no game to answer: every `.call` resolves with a
 * successful result and every `.trigger` does nothing, so the screens stay
 * usable. The real client is typed with the server router either way.
 */
function createMockServer(): BrowserToServer {
  const node = (path = ''): unknown =>
    new Proxy(() => {}, {
      get(_target, prop) {
        if (prop === 'call') {
          return (...args: unknown[]) => {
            console.log('[mock] server call', args);
            if (path === 'inventory.view' || path === 'inventory.action') {
              const item = 'Items.FirstAidWhiffV0';
              const view = { entries: [{ id: 1, item, quantity: 3, quality: null, parts: [], worn: false, equipSlot: null, metadata: null }],
                weight: 0.6, max: 60, quick: { heal: item, throw: null }, ground: [], nearby: [],
                catalog: { [item]: { category: 'consumable', weight: 0.2, effect: { health: true } } } };
              return Promise.resolve(path === 'inventory.view' ? view : { result: { ok: false, reason: 'inventory.notReady' }, view });
            }
            if (path === 'adminTools.players') return Promise.resolve([
              { id: 1, nickname: 'V', self: true, ping: 32, character: { id: 5, name: 'V', accountId: 1 } },
              { id: 12, nickname: 'Judy', self: false, ping: 67, character: { id: 8, name: 'Judy Alvarez', accountId: 7 } },
            ]);
            if (path === 'adminTools.people') return Promise.resolve([
              { kind: 'player', id: 12, name: 'Judy Alvarez', online: true },
              { kind: 'character', id: 8, name: 'Judy Alvarez', online: true, accountId: 7 },
              { kind: 'organization', id: 1, name: 'NCPD' },
            ]);
            if (path === 'adminTools.announce') return Promise.resolve({ ok: true });
            if (path === 'adminTools.places') return Promise.resolve(placesMock(args[0] as PlacesAction));
            if (path === 'adminTools.itpSettings') return Promise.resolve({ ...itpDefaults });
            if (path === 'adminTools.setItpSettings') return Promise.resolve(true);
            if (path === 'adminTools.worldEntities') return Promise.resolve([]);
            if (path === 'adminTools.bank') return Promise.resolve(bankMock(args[0] as BankAction));
            if (path === 'adminTools.itpThirdPerson') return Promise.resolve(true);
            if (path === 'adminTools.setItpThirdPerson') return Promise.resolve(true);
            if (path === 'adminTools.execute') {
              if ((args[0] as ToolAction).action === 'godmode') ui.view.godmode = ui.view.godmode !== true;
              return Promise.resolve(true);
            }
            if (path === 'admin.execute') {
              const action = args[0] as AdminAction;
              if (action.action === 'noclip') {
                ui.view.noclip = ui.view.noclip !== true;
              } else if (action.action === 'stealth') {
                ui.view.invisible = ui.view.invisible !== true;
              }
              return Promise.resolve(true);
            }
            return Promise.resolve({ ok: true });
          };
        }
        if (prop === 'trigger') {
          return (...args: unknown[]) => console.log('[mock] server trigger', args);
        }
        return node(path ? `${path}.${String(prop)}` : String(prop));
      },
    });
  return node() as BrowserToServer;
}

/** Calls from the cyberrp page to the cyberrp server (types come from the server router). */
export const server: BrowserToServer = IS_MP_MOCKED
  ? createMockServer()
  : createRouterClient<ServerRouter, MpEnv.BROWSER, MpEnv.SERVER>({
      rpc,
      targetEnv: MpEnv.SERVER,
    });
