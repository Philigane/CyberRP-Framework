import { describe, expect, it, vi } from 'vitest';
import type { MenuDef } from '../../shared/ui';
import { createMenus } from '../src/ui/menus';

const def: MenuDef = {
  title: { fr: 'Boutique', en: 'Shop' },
  items: [
    { kind: 'button', id: 'buy', label: { fr: 'Acheter', en: 'Buy' } },
    { kind: 'toggle', id: 'gift', label: 'Cadeau', value: false },
  ],
};

function setup() {
  let other = false;
  const show = vi.fn();
  const hide = vi.fn();
  const reply = vi.fn();
  const menus = createMenus({
    show,
    hide,
    otherScreenOpen: () => other,
    locale: () => 'en',
    reply,
    log: vi.fn(),
  });
  const token = () => (show.mock.calls.at(-1)?.[0] as { token: number }).token;
  return {
    show,
    hide,
    reply,
    menus,
    token,
    setOther: (v: boolean) => {
      other = v;
    },
  };
}
const handlers = () => ({
  onSelect: vi.fn(),
  onChange: vi.fn(),
  onClose: vi.fn(),
});

describe('client menus', () => {
  it('draws the menu in the player language and passes the choice on', () => {
    const { show, menus, token } = setup();
    const h = handlers();
    menus.open('shop', def, h);
    expect(show.mock.calls[0][0].def.title).toBe('Shop');
    menus.change(token(), 'gift', { gift: true });
    menus.select(token(), 'buy', { gift: true });
    expect(h.onChange).toHaveBeenCalledWith('gift', { gift: true });
    expect(h.onSelect).toHaveBeenCalledWith('buy', { gift: true });
  });
  it('opening a second menu closes the first and calls its onClose', () => {
    const { menus, token } = setup();
    const first = handlers();
    menus.open('shop', def, first);
    const old = token();
    const second = handlers();
    menus.open('bank', def, second);
    expect(first.onClose).toHaveBeenCalledTimes(1);
    menus.select(old, 'buy', {});
    expect(first.onSelect).not.toHaveBeenCalled();
  });
  it('Escape from the page closes it and calls onClose once', () => {
    const { hide, menus, token } = setup();
    const h = handlers();
    menus.open('shop', def, h);
    menus.closed(token());
    menus.closed(token());
    expect(h.onClose).toHaveBeenCalledTimes(1);
    expect(hide).toHaveBeenCalled();
  });
  it('the handle updates and closes its own menu only', () => {
    const { show, menus } = setup();
    const h = handlers();
    const m = menus.open('shop', def, h);
    m.update({ ...def, title: 'Neuf' });
    expect(show.mock.calls.at(-1)?.[0].def.title).toBe('Neuf');
    menus.open('bank', def, handlers());
    m.update(def);
    m.close();
    expect(show).toHaveBeenCalledTimes(3);
  });
  it('throws when another screen is open', () => {
    const { menus, setOther } = setup();
    setOther(true);
    expect(() => menus.open('shop', def, handlers())).toThrow();
  });
  it('a stopped resource takes its menu away; others stay', () => {
    const { menus } = setup();
    const h = handlers();
    menus.open('shop', def, h);
    menus.releaseOwner('bank');
    expect(h.onClose).not.toHaveBeenCalled();
    menus.releaseOwner('shop');
    expect(h.onClose).toHaveBeenCalledTimes(1);
  });
  it('a handler that throws is logged, not passed on', () => {
    const { menus, token } = setup();
    menus.open('shop', def, {
      onSelect: () => {
        throw new Error('boom');
      },
    });
    expect(() => menus.select(token(), 'buy', {})).not.toThrow();
  });
  it('confirm resolves true on « Oui », false when closed', async () => {
    const { menus, token } = setup();
    const yes = menus.confirm('shop', { title: 'Sûr ?', text: 'Acheter' });
    menus.select(token(), 'yes', {});
    await expect(yes).resolves.toBe(true);
    const no = menus.confirm('shop', { title: 'Sûr ?', text: 'Acheter' });
    menus.closed(token());
    await expect(no).resolves.toBe(false);
  });
  it('input resolves the text, keeps waiting on a refused number, null when closed', async () => {
    const { menus, token } = setup();
    const text = menus.input('shop', { title: 'Nom', label: 'Nom' });
    menus.select(token(), 'submit', { value: ' Jackie ' });
    await expect(text).resolves.toBe('Jackie');
    const n = menus.input('shop', {
      title: 'Montant',
      label: '€$',
      numeric: true,
    });
    let settled = false;
    void n.then(() => {
      settled = true;
    });
    menus.select(token(), 'submit', { value: 'abc' });
    await Promise.resolve();
    expect(settled).toBe(false);
    menus.closed(token());
    await expect(n).resolves.toBeNull();
  });
  it('a server menu replies with the choice, or busy when another screen is open', () => {
    const { menus, reply, token, setOther, hide } = setup();
    menus.openFromServer(41, def);
    menus.select(token(), 'buy', { gift: true });
    expect(reply).toHaveBeenLastCalledWith(41, {
      item: 'buy',
      values: { gift: true },
    });
    expect(hide).toHaveBeenCalled();
    setOther(true);
    menus.openFromServer(42, def);
    expect(reply).toHaveBeenLastCalledWith(42, { closed: 'busy' });
  });
  it('a server menu closed by the player or by the server', () => {
    const { menus, reply, token, hide } = setup();
    menus.openFromServer(7, def);
    menus.closed(token());
    expect(reply).toHaveBeenLastCalledWith(7, { closed: 'player' });
    menus.openFromServer(8, def);
    const calls = reply.mock.calls.length;
    menus.closeFromServer(8);
    expect(reply.mock.calls.length).toBe(calls);
    expect(hide).toHaveBeenCalledTimes(2);
  });
  it('closeAll when the character is dropped', () => {
    const { menus, reply } = setup();
    const h = handlers();
    menus.open('shop', def, h);
    menus.closeAll();
    expect(h.onClose).toHaveBeenCalledTimes(1);
    menus.openFromServer(9, def);
    menus.closeAll();
    expect(reply).toHaveBeenLastCalledWith(9, { closed: 'gone' });
  });
});
