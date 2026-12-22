import { describe, expect, it, vi } from 'vitest';
import type { MenuDef } from '../../../shared/ui';
import { createServerMenus } from '../../src/ui/menus';
import { menuDefSchema } from '../../src/ui/schemas';

const def: MenuDef = {
  title: { fr: 'Garage', en: 'Garage' },
  items: [
    { kind: 'toggle', id: 'lights', label: 'Phares', value: false },
    { kind: 'button', id: 'go', label: { fr: 'Valider', en: 'Confirm' } },
    { kind: 'button', id: 'off', label: 'Désactivé', disabled: true },
    {
      kind: 'submenu',
      id: 'more',
      label: 'Plus',
      menu: {
        title: 'Plus',
        items: [
          { kind: 'number', id: 'n', label: 'N', min: 0, max: 10, value: 2 },
          { kind: 'button', id: 'deep', label: 'Profond' },
        ],
      },
    },
  ],
};

function setup() {
  const open = vi.fn();
  const close = vi.fn();
  const log = vi.fn();
  const menus = createServerMenus({
    send: { open, close },
    locale: () => 'en',
    log,
  });
  const tokenOf = (call = -1) => open.mock.calls.at(call)?.[1] as number;
  return { open, close, log, menus, tokenOf };
}

describe('server menus', () => {
  it('sends the menu resolved in the player language and resolves with the chosen button', async () => {
    const { open, menus, tokenOf } = setup();
    const result = menus.open('probe', 4, def);
    expect(open.mock.calls[0][0]).toBe(4);
    expect(open.mock.calls[0][2].items[1].label).toBe('Confirm');
    menus.result(4, tokenOf(), { item: 'go', values: { lights: true } });
    await expect(result).resolves.toEqual({
      item: 'go',
      values: { lights: true },
    });
  });
  it('a button of a sub-menu counts, values out of range or unknown are dropped', async () => {
    const { menus, tokenOf } = setup();
    const result = menus.open('probe', 4, def);
    menus.result(4, tokenOf(), {
      item: 'deep',
      values: { n: 99, lights: true, bogus: 'x' },
    });
    await expect(result).resolves.toEqual({
      item: 'deep',
      values: { lights: true },
    });
  });
  it('ignores a disabled or unknown button and the token of another player', async () => {
    const { menus, tokenOf } = setup();
    const result = menus.open('probe', 4, def);
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    menus.result(4, tokenOf(), { item: 'off', values: {} });
    menus.result(4, tokenOf(), { item: 'nope', values: {} });
    menus.result(5, tokenOf(), { item: 'go', values: {} });
    await Promise.resolve();
    expect(settled).toBe(false);
    menus.result(4, tokenOf(), { closed: 'player' });
    await expect(result).resolves.toEqual({ closed: 'player' });
  });
  it('passes on busy when another screen is open on the client', async () => {
    const { menus, tokenOf } = setup();
    const result = menus.open('probe', 4, def);
    menus.result(4, tokenOf(), { closed: 'busy' });
    await expect(result).resolves.toEqual({ closed: 'busy' });
  });
  it('resolves gone when the player drops, and only their menus', async () => {
    const { menus } = setup();
    const mine = menus.open('probe', 4, def);
    const theirs = menus.open('probe', 5, def);
    menus.dropped(4);
    await expect(mine).resolves.toEqual({ closed: 'gone' });
    let settled = false;
    void theirs.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
  });
  it('a stopped resource closes its menus on the clients and resolves them gone', async () => {
    const { menus, close, tokenOf } = setup();
    const result = menus.open('probe', 4, def);
    const token = tokenOf();
    menus.releaseOwner('probe');
    await expect(result).resolves.toEqual({ closed: 'gone' });
    expect(close).toHaveBeenCalledWith(4, token);
  });
  it('close(player) closes it on the client and resolves gone', async () => {
    const { menus, close } = setup();
    const result = menus.open('probe', 4, def);
    menus.close(4);
    await expect(result).resolves.toEqual({ closed: 'gone' });
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('rejects an invalid menu', async () => {
    const { menus, open } = setup();
    await expect(
      menus.open('probe', 4, { title: 'x', items: [] }),
    ).rejects.toThrow();
    expect(open).not.toHaveBeenCalled();
  });
  it('confirm is true on « Oui », false otherwise; input gives the text or null', async () => {
    const { menus, tokenOf } = setup();
    const yes = menus.confirm('probe', 4, {
      title: 'Sûr ?',
      text: 'Vendre la voiture',
    });
    menus.result(4, tokenOf(), { item: 'yes', values: {} });
    await expect(yes).resolves.toBe(true);
    const no = menus.confirm('probe', 4, { title: 'Sûr ?', text: 'Vendre' });
    menus.result(4, tokenOf(), { closed: 'player' });
    await expect(no).resolves.toBe(false);
    const name = menus.input('probe', 4, {
      title: 'Nom',
      label: 'Plaque',
      max: 8,
    });
    menus.result(4, tokenOf(), { item: 'submit', values: { value: ' NC-1 ' } });
    await expect(name).resolves.toBe('NC-1');
    const gone = menus.input('probe', 4, { title: 'Nom', label: 'Plaque' });
    menus.dropped(4);
    await expect(gone).resolves.toBeNull();
  });
  it('a numeric input refuses text', async () => {
    const { menus, tokenOf } = setup();
    const n = menus.input('probe', 4, {
      title: 'Montant',
      label: '€$',
      numeric: true,
    });
    menus.result(4, tokenOf(), { item: 'submit', values: { value: 'abc' } });
    await expect(n).resolves.toBeNull();
  });
});

describe('menu schema', () => {
  const level = (n: number): MenuDef => ({
    title: 't',
    items: [
      n > 1
        ? { kind: 'submenu', id: 's', label: 's', menu: level(n - 1) }
        : { kind: 'button', id: 'b', label: 'b' },
    ],
  });
  it('refuses 101 items, a depth of 6 and duplicate ids; accepts depth 5', () => {
    const many = {
      title: 't',
      items: Array.from({ length: 101 }, (_, i) => ({
        kind: 'button',
        id: `b${i}`,
        label: 'b',
      })),
    };
    expect(menuDefSchema.safeParse(many).success).toBe(false);
    expect(menuDefSchema.safeParse(level(6)).success).toBe(false);
    expect(menuDefSchema.safeParse(level(5)).success).toBe(true);
    expect(
      menuDefSchema.safeParse({
        title: 't',
        items: [
          { kind: 'button', id: 'a', label: 'a' },
          { kind: 'button', id: 'a', label: 'b' },
        ],
      }).success,
    ).toBe(false);
  });
  it('refuses a choice value outside its options and a number out of range', () => {
    expect(
      menuDefSchema.safeParse({
        title: 't',
        items: [
          {
            kind: 'choice',
            id: 'c',
            label: 'c',
            options: [{ value: 'a', label: 'A' }],
            value: 'z',
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      menuDefSchema.safeParse({
        title: 't',
        items: [
          { kind: 'number', id: 'n', label: 'n', min: 0, max: 5, value: 6 },
        ],
      }).success,
    ).toBe(false);
  });
});
