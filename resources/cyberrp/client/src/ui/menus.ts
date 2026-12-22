import type { Locale, MenuHandle, MenuHandlers } from '@cyberrp/sdk/types';
import {
  CONFIRM_YES,
  type ConfirmOptions,
  confirmMenu,
  INPUT_SUBMIT,
  type InputOptions,
  inputAnswer,
  inputMenu,
  type MenuDef,
  type MenuResult,
  type MenuValues,
  resolveMenu,
} from '../../../shared/ui';

/** What the page draws: `def` is already in the player's language. */
export interface UiMenuView {
  token: number;
  def: MenuDef;
}

export interface MenusDeps {
  /** draws (or redraws) the menu on the page and takes the focus */
  show(view: UiMenuView): void;
  /** takes the menu off the page */
  hide(): void;
  /** another CyberRP screen than a menu is open */
  otherScreenOpen(): boolean;
  locale(): Locale;
  /** how a server menu ended (its server token) */
  reply(serverToken: number, result: MenuResult): void;
  log(message: string, error?: unknown): void;
}

interface Open {
  token: number;
  owner: string;
  def: MenuDef;
  handlers: Partial<MenuHandlers>;
  /** a server menu: its token there, and its answer when the character is dropped */
  server?: { token: number; gone(): void };
}

/**
 * Lot 9: the one generic menu of the page, opened by a client resource
 * (handlers) or by the server (a token answered once). Opening one closes the
 * previous one, whose `onClose` is called.
 */
export function createMenus(d: MenusDeps) {
  let current: Open | undefined;
  let seq = 0;

  const call = (what: string, fn: () => void): void => {
    try {
      fn();
    } catch (error) {
      d.log(`CyberRP: a menu ${what} handler failed`, error);
    }
  };
  const draw = (open: Open): void =>
    d.show({ token: open.token, def: resolveMenu(open.def, d.locale()) });

  /** ends the current menu; `hide` false when another menu takes its place */
  const end = (hide: boolean): void => {
    const open = current;
    if (!open) return;
    current = undefined;
    if (hide) d.hide();
    if (open.handlers.onClose) call('close', () => open.handlers.onClose?.());
  };

  const open = (
    owner: string,
    def: MenuDef,
    handlers: Partial<MenuHandlers>,
    server?: Open['server'],
  ): MenuHandle => {
    if (d.otherScreenOpen()) throw new Error('CyberRP: another screen is open');
    end(false);
    const entry: Open = {
      token: ++seq,
      owner,
      def,
      handlers,
      ...(server ? { server } : {}),
    };
    current = entry;
    draw(entry);
    return {
      update(next: MenuDef) {
        if (current !== entry) return;
        entry.def = next;
        draw(entry);
      },
      close() {
        if (current === entry) end(true);
      },
    };
  };

  return {
    open: (owner: string, def: MenuDef, handlers: MenuHandlers): MenuHandle =>
      open(owner, def, handlers),
    input(owner: string, o: InputOptions): Promise<string | null> {
      return new Promise((resolve) => {
        let done = false;
        const settle = (value: string | null) => {
          if (done) return;
          done = true;
          resolve(value);
        };
        try {
          const handle = open(owner, inputMenu(o), {
            onSelect(item: string, values: MenuValues) {
              const answer =
                item === INPUT_SUBMIT ? inputAnswer(o, values) : undefined;
              if (answer === undefined) return;
              settle(answer);
              handle.close();
            },
            onClose: () => settle(null),
          });
        } catch (error) {
          d.log('CyberRP: input not opened', error);
          settle(null);
        }
      });
    },
    confirm(owner: string, o: ConfirmOptions): Promise<boolean> {
      return new Promise((resolve) => {
        let done = false;
        const settle = (value: boolean) => {
          if (done) return;
          done = true;
          resolve(value);
        };
        try {
          const handle = open(owner, confirmMenu(o), {
            onSelect(item: string) {
              settle(item === CONFIRM_YES);
              handle.close();
            },
            onClose: () => settle(false),
          });
        } catch (error) {
          d.log('CyberRP: confirm not opened', error);
          settle(false);
        }
      });
    },
    /** a menu the server opened; the first button chosen ends it */
    openFromServer(serverToken: number, def: MenuDef): void {
      let answered = false;
      const answer = (r: MenuResult) => {
        if (answered) return;
        answered = true;
        call('server reply', () => d.reply(serverToken, r));
      };
      if (d.otherScreenOpen()) {
        answer({ closed: 'busy' });
        return;
      }
      const handle = open(
        'server',
        def,
        {
          onSelect(item: string, values: MenuValues) {
            answer({ item, values });
            handle.close();
          },
          onClose: () => answer({ closed: 'player' }),
        },
        { token: serverToken, gone: () => answer({ closed: 'gone' }) },
      );
    },
    /** the server closed its menu (it already settled on its side) */
    closeFromServer(serverToken: number): void {
      if (current?.server?.token !== serverToken) return;
      current = undefined;
      d.hide();
    },
    /** page: a button chosen */
    select(token: number, item: string, values: MenuValues): void {
      const open = current;
      if (open?.token !== token || !open.handlers.onSelect) return;
      call('select', () => open.handlers.onSelect?.(item, values));
    },
    /** page: a value changed */
    change(token: number, item: string, values: MenuValues): void {
      const open = current;
      if (open?.token !== token || !open.handlers.onChange) return;
      call('change', () => open.handlers.onChange?.(item, values));
    },
    /** page: the player closed the menu (Escape, Backspace on the root) */
    closed(token: number): void {
      if (current?.token === token) end(true);
    },
    /** the resource stopped */
    releaseOwner(owner: string): void {
      if (current?.owner === owner) end(true);
    },
    /** the character was dropped: server menus answer `gone` */
    closeAll(): void {
      const open = current;
      if (!open) return;
      current = undefined;
      d.hide();
      if (open.server) open.server.gone();
      else if (open.handlers.onClose)
        call('close', () => open.handlers.onClose?.());
    },
  };
}

export type Menus = ReturnType<typeof createMenus>;
