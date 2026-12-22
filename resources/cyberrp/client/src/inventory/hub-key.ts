import type { MpClient } from '@cybermp/client-types';

export type HubDecision = 'open' | 'map' | 'block' | 'pass';

/**
 * What the game's hub key does. In an RP session the inventory action opens our
 * screen (on its press, type 0; the release arrives as type 1), the map action
 * opens the holo map the same way, and the other hub menus are blocked. The pause menu passes, or the player could not quit, except
 * for the Escape press the inventory screen or the holo map just took to close itself.
 */
export function hubDecision(name: string, type: number, active: boolean, swallowPause = false): HubDecision {
  if (active && swallowPause && name === 'OpenPauseMenu') return 'block';
  if (!active || name === 'OpenPauseMenu' || !/menu|hub|inventory/i.test(name)) return 'pass';
  if (name === 'OpenInventoryMenu') return type === 0 ? 'open' : 'block';
  if (name === 'OpenMapMenu') return type === 0 ? 'map' : 'block';
  return 'block';
}

interface HubHandlers {
  active(): boolean;
  /** true just after an Escape the inventory screen or the holo map took */
  swallowsPause?(): boolean;
  canOpen(): boolean;
  open(): void;
  canOpenMap(): boolean;
  openMap(): void;
}
// Overrides have no uninstall API: install once per JS realm, swap the handlers instead.
type Session = typeof globalThis & { __cyberrpHubKey?: { handlers: HubHandlers | undefined } };
const session = globalThis as Session;

/**
 * Overrides gameuiInGameMenuGameController.OnAction, the only place the hub keys
 * can be stopped without freezing the game (a hub menu block or a menu scenario
 * override freezes it). The gamepad inventory button raises the same action.
 */
export function installHubKey(mp: MpClient, handlers: HubHandlers, log: (message: string, error?: unknown) => void) {
  if (session.__cyberrpHubKey) { session.__cyberrpHubKey.handlers = handlers; return; }
  const state: { handlers: HubHandlers | undefined } = { handlers };
  session.__cyberrpHubKey = state;
  const game = mp.game;
  try {
    // Generated override generics only expose instance methods: keep the loose type at this boundary.
    (game.override as (name: string, method: string, callback: (self: any, ...args: any[]) => any) => void)
      .call(game, 'gameuiInGameMenuGameController', 'OnAction', (_self: any, ...args: any[]) => {
        const origin = args.pop() as (...originalArgs: unknown[]) => boolean;
        let decision: HubDecision = 'pass';
        try {
          const h = state.handlers;
          if (h) {
            const input = game.gameinputScriptListenerAction;
            const name = game.NameToString(input.GetName(args[0]));
            decision = hubDecision(name, Number(input.GetType(args[0])), h.active(), h.swallowsPause?.() ?? false);
            // inside the game's input callback the page cannot take the mouse: open once it returned
            if (decision === 'open' && h.canOpen()) setTimeout(() => {
              try { h.open(); } catch (e) { log('CyberRP: [inventory] opening the screen failed', e); }
            }, 0);
            if (decision === 'map' && h.canOpenMap()) setTimeout(() => {
              try { h.openMap(); } catch (e) { log('CyberRP: [holo-map] opening the map failed', e); }
            }, 0);
          }
        } catch (e) { log('CyberRP: [inventory] hub key failed', e); decision = 'pass'; }
        return decision === 'pass' ? origin(...args) : true;
      });
  } catch (e) { log('CyberRP: [inventory] hub key override not installed', e); }
}
