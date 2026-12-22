import type { Locale } from '@cyberrp/sdk/types';
import {
  CONFIRM_YES,
  type ConfirmOptions,
  confirmMenu,
  fitMenuValue,
  type InputOptions,
  inputAnswer,
  inputMenu,
  type MenuDef,
  type MenuResult,
  type MenuValues,
  menuItems,
  resolveMenu,
} from '../../../shared/ui';
import { menuDefSchema } from './schemas';

export interface ServerMenusDeps {
  send: {
    /** draws the menu (already in the player's language) on the player's page */
    open(playerId: number, token: number, def: MenuDef): void;
    close(playerId: number, token: number): void;
  };
  locale(playerId: number): Locale;
  log(message: string, error?: unknown): void;
}

interface Pending {
  playerId: number;
  owner: string;
  def: MenuDef;
  resolve(r: MenuResult): void;
}

/**
 * Lot 9: menus the server opens on a player's page. Sub-menus are browsed on
 * the client; the promise settles on the first button chosen, when the player
 * closes the menu, leaves, or the resource that opened it stops.
 */
export function createServerMenus(d: ServerMenusDeps) {
  const pending = new Map<number, Pending>();
  let seq = 0;

  const settle = (
    token: number,
    r: MenuResult,
    closeOnClient = false,
  ): void => {
    const entry = pending.get(token);
    if (!entry) return;
    pending.delete(token);
    if (closeOnClient) {
      try {
        d.send.close(entry.playerId, token);
      } catch (error) {
        d.log(
          `CyberRP: closing menu ${token} of player ${entry.playerId} failed`,
          error,
        );
      }
    }
    entry.resolve(r);
  };

  /** The chosen button and the values of the menu, or undefined when the client sent something the menu does not hold. */
  const check = (def: MenuDef, r: MenuResult): MenuResult | undefined => {
    if ('closed' in r) return r;
    const items = menuItems(def);
    const chosen = items.find((i) => i.id === r.item);
    if (chosen?.kind !== 'button' || chosen.disabled) return undefined;
    const values: MenuValues = {};
    for (const item of items) {
      if (!(item.id in r.values)) continue;
      const value = fitMenuValue(item, r.values[item.id]);
      if (value !== undefined) values[item.id] = value;
    }
    return { item: r.item, values };
  };

  const open = (
    owner: string,
    playerId: number,
    def: MenuDef,
  ): Promise<MenuResult> => {
    const parsed = menuDefSchema.safeParse(def);
    if (!parsed.success)
      return Promise.reject(
        new TypeError(`CyberRP: invalid menu: ${parsed.error.message}`),
      );
    const token = ++seq;
    return new Promise<MenuResult>((resolve) => {
      pending.set(token, { playerId, owner, def: parsed.data, resolve });
      try {
        d.send.open(
          playerId,
          token,
          resolveMenu(parsed.data, d.locale(playerId)),
        );
      } catch (error) {
        d.log(`CyberRP: opening a menu for player ${playerId} failed`, error);
        settle(token, { closed: 'gone' });
      }
    });
  };

  return {
    open,
    /** closes the player's server menus; they resolve `{ closed: 'gone' }` */
    close(playerId: number): void {
      for (const [token, entry] of [...pending])
        if (entry.playerId === playerId)
          settle(token, { closed: 'gone' }, true);
    },
    async input(
      owner: string,
      playerId: number,
      o: InputOptions,
    ): Promise<string | null> {
      // a text the input refuses (empty, not a number) reads as cancelled: the client closed the menu
      const r = await open(owner, playerId, inputMenu(o));
      return 'closed' in r ? null : (inputAnswer(o, r.values) ?? null);
    },
    async confirm(
      owner: string,
      playerId: number,
      o: ConfirmOptions,
    ): Promise<boolean> {
      const r = await open(owner, playerId, confirmMenu(o));
      return !('closed' in r) && r.item === CONFIRM_YES;
    },
    /** the client's answer; a token unknown or of another player is ignored */
    result(playerId: number, token: number, r: MenuResult): void {
      const entry = pending.get(token);
      if (!entry || entry.playerId !== playerId) return;
      const checked = check(entry.def, r);
      if (!checked) {
        d.log(
          `CyberRP: menu ${token} of player ${playerId}: answer not in the menu ignored`,
        );
        return;
      }
      settle(token, checked);
    },
    /** the player left or lost their character */
    dropped(playerId: number): void {
      for (const [token, entry] of [...pending])
        if (entry.playerId === playerId) settle(token, { closed: 'gone' });
    },
    /** the resource stopped */
    releaseOwner(owner: string): void {
      for (const [token, entry] of [...pending])
        if (entry.owner === owner) settle(token, { closed: 'gone' }, true);
    },
  };
}

export type ServerMenus = ReturnType<typeof createServerMenus>;
