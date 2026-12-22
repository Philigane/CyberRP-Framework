import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorldReady } from '../src/game/world-ready';
import { createRestore, type RestoreDeps } from '../src/restore';

const OPTIONS = [
  { category: 'head' as const, slot: 2, name: 'hairstyle', index: 4 },
  { category: 'body' as const, slot: 0, name: 'tattoo', index: 1 },
];

function setup(over: Partial<RestoreDeps> = {}, opts: { resetAt?: number } = {}) {
  const events: string[] = [];
  let elapsed = 0;
  let reset = false;
  const game = new Map<string, number>([
    ['head:2', 0],
    ['body:0', 0],
  ]);
  const gives: string[] = [];
  const equips: string[] = [];
  const deps: RestoreDeps = {
    readSex: () => 'male',
    editor: {
      open: vi.fn(async () => 0),
      confirm: vi.fn(() => {
        events.push('confirm');
        return true;
      }),
      isOpen: () => false,
      leave: vi.fn(() => 'nothing to leave'),
      whenClosed: (fn: () => void) => fn(),
      closeMenu: vi.fn(() => 'mirror CloseMenu sent'),
    },
    world: {
      wait: vi.fn(async () => ({ waitedMs: 0, state: 'Hidden', player: true, capped: false })),
      state: () => 'Hidden',
    },
    options: {
      isReady: () => true,
      read: () =>
        [...game].map(([k, index]) => {
          const [category, slot] = k.split(':');
          return { category: category as 'head', slot: Number(slot), name: 'x', index };
        }),
      apply: (saved) => {
        let applied = 0;
        for (const s of saved) {
          const k = `${s.category}:${s.slot}`;
          if (game.get(k) !== s.index) {
            game.set(k, s.index);
            applied++;
          }
        }
        return { applied };
      },
      set: () => {},
      count: () => 10,
    },
    muteSfx: () => () => {},
    hideNativeUi: () => () => {},
    cover: vi.fn(),
    wait: async (ms) => {
      elapsed += ms;
      if (opts.resetAt !== undefined && !reset && elapsed >= opts.resetAt) {
        reset = true;
        // The game re-initializes its options after the puppet is ready.
        for (const k of game.keys()) game.set(k, 0);
      }
    },
    log: () => {},
    ...over,
  };
  return { deps, restore: createRestore(deps), events, gives, equips, game };
}

const PAYLOAD = {
  locale: 'fr' as const,
  sex: 'male' as const,
  options: OPTIONS,
  look: null,
};

describe('restore', () => {
  it('restore payload has no garments and the restore never touches clothes', async () => {
    const t = setup();
    expect('garments' in PAYLOAD).toBe(false);
    await t.restore.restore(PAYLOAD);
    expect('wardrobe' in t.deps).toBe(false);
    expect(t.gives).toHaveLength(0);
    expect(t.equips).toHaveLength(0);
  });

  it('always runs the editor pass under the cover (look is never saved)', async () => {
    const t = setup();
    await t.restore.restore(PAYLOAD);
    expect(t.deps.editor.open).toHaveBeenCalledTimes(1);
    expect(t.events).toContain('confirm');
    expect(t.deps.cover).toHaveBeenNthCalledWith(1, true, 'fr');
    expect(t.deps.cover).toHaveBeenLastCalledWith(false);
  });

  it('re-reads the options at 2 s and applies them again when the game reset them', async () => {
    const t = setup({}, { resetAt: 1500 });
    await t.restore.restore(PAYLOAD);
    expect(t.game.get('head:2')).toBe(4);
    expect(t.game.get('body:0')).toBe(1);
  });

  it('waits for the spawned body before applying the saved options', async () => {
    const readSex = vi.fn(() => 'male' as const).mockReturnValueOnce('female' as never);
    const t = setup({ readSex });
    await t.restore.restore(PAYLOAD);
    expect(readSex).toHaveBeenCalledTimes(2);
    expect(t.game.get('head:2')).toBe(4);
  });

  it('skips the mirror on a body mismatch', async () => {
    const logs: string[] = [];
    const t = setup({
      readSex: () => 'female',
      log: (m) => void logs.push(m),
    });
    await t.restore.restore(PAYLOAD);
    expect(t.game.get('head:2')).toBe(0);
    expect(t.deps.editor.open).not.toHaveBeenCalled();
    expect(logs.some((l) => l.includes('spawned body is female, expected male'))).toBe(true);
  });

  it('on the time cap it stops the work and lifts the cover', async () => {
    const t = setup({
      capMs: 20,
      wait: () => new Promise((resolve) => setTimeout(resolve, 1)),
      editor: {
        open: vi.fn(() => new Promise<number>((resolve) => setTimeout(() => resolve(0), 80))),
        confirm: vi.fn(() => true),
        isOpen: () => false,
        leave: vi.fn(() => 'nothing to leave'),
        whenClosed: (fn: () => void) => fn(),
        closeMenu: vi.fn(() => 'no mirror'),
      },
    });
    await t.restore.restore(PAYLOAD);
    expect(t.deps.cover).toHaveBeenLastCalledWith(false);
    await new Promise((resolve) => setTimeout(resolve, 150));
  });

  it('lifts the cover by the cap even when the editor open hangs', async () => {
    const t = setup({
      capMs: 60,
      graceMs: 20,
      wait: () => new Promise((resolve) => setTimeout(resolve, 1)),
      editor: {
        open: vi.fn(() => new Promise<number>((resolve) => setTimeout(() => resolve(0), 600))),
        confirm: vi.fn(() => true),
        isOpen: () => true,
        leave: vi.fn(() => 'mirror sent to idle'),
        whenClosed: () => {},
        closeMenu: vi.fn(() => 'mirror CloseMenu sent'),
      },
    });
    const started = Date.now();
    await t.restore.restore(PAYLOAD);
    expect(Date.now() - started).toBeLessThan(300);
    expect(t.deps.cover).toHaveBeenLastCalledWith(false);
    await new Promise((resolve) => setTimeout(resolve, 900));
  });

  describe('always gives the control back', () => {
    function control(over: Partial<RestoreDeps['editor']> = {}, more: Partial<RestoreDeps> = {}) {
      const order: string[] = [];
      let open = false;
      const closers: Array<() => void> = [];
      /** The editor closes (OnLeaveScenario): the deferred callbacks run. */
      const closeNow = () => {
        open = false;
        for (const fn of closers.splice(0)) fn();
      };
      const editor: RestoreDeps['editor'] = {
        open: vi.fn(async () => {
          open = true; // the mirror was entered but its puppet never got ready
          throw new Error('Timed out opening the character editor (1 tries)');
        }),
        confirm: vi.fn(() => false), // no editor menu yet
        isOpen: () => open,
        leave: vi.fn(() => {
          order.push('leave');
          closeNow();
          return 'mirror sent to idle';
        }),
        whenClosed: (fn: () => void) => {
          if (!editor.isOpen()) fn();
          else closers.push(fn);
        },
        closeMenu: vi.fn(() => 'mirror CloseMenu sent'),
        ...over,
      };
      const t = setup({
        editor,
        hideNativeUi: () => () => void order.push('showUi'),
        muteSfx: () => () => void order.push('unmute'),
        cover: vi.fn((on: boolean) => void order.push(`cover:${on}`)),
        ...more,
      });
      return { ...t, order, editor, closers, closeNow };
    }

    it('leaves the editor by force when the open fails and confirm cannot close it', async () => {
      const t = control();
      await t.restore.restore(PAYLOAD);
      expect(t.editor.leave).toHaveBeenCalled();
      expect(t.editor.isOpen()).toBe(false);
      expect(t.order).toEqual(expect.arrayContaining(['leave', 'showUi', 'unmute']));
      expect(t.order.indexOf('leave')).toBeLessThan(t.order.indexOf('cover:false'));
      expect(t.order.indexOf('showUi')).toBeLessThan(t.order.indexOf('cover:false'));
      expect(t.order.indexOf('unmute')).toBeLessThan(t.order.indexOf('cover:false'));
    });

    it('leaves the editor by force when confirm does not close it, and unmutes only once it closes', async () => {
      let stuck = true;
      const t = control({
        open: vi.fn(async () => 0),
        confirm: vi.fn(() => true), // accepted, but the editor stays open
        isOpen: () => stuck,
        leave: vi.fn(() => {
          t.order.push('leave');
          return 'mirror NOT sent to idle'; // the leave does not close it either
        }),
      });
      await t.restore.restore(PAYLOAD);
      expect(t.editor.confirm).toHaveBeenCalled();
      expect(t.editor.leave).toHaveBeenCalled();
      expect(t.deps.cover).toHaveBeenLastCalledWith(false);
      // No editor sounds over the mirror still open (the interface was given
      // back right before the confirm).
      expect(t.order).not.toContain('unmute');
      stuck = false;
      for (const fn of t.closers.splice(0)) fn();
      expect(t.order).toContain('unmute');
      expect(t.order.filter((e) => e === 'showUi')).toHaveLength(1);
    });

    it('does not leave after a confirm that closes the editor, and gives the interface back before the confirm', async () => {
      let open = false;
      let committing = false;
      const t = control({
        open: vi.fn(async () => {
          open = true;
          return 0;
        }),
        isOpen: () => open,
        confirm: vi.fn(() => {
          t.order.push('confirm');
          committing = true;
          return true;
        }),
      }, {
        // The commit takes a moment: the editor closes at the next wait.
        wait: async () => {
          if (committing) open = committing = false;
        },
      });
      await t.restore.restore(PAYLOAD);
      expect(t.editor.confirm).toHaveBeenCalled();
      expect(t.editor.leave).not.toHaveBeenCalled();
      expect(t.order.indexOf('showUi')).toBeLessThan(t.order.indexOf('confirm'));
      expect(t.order.filter((e) => e === 'showUi')).toHaveLength(1);
      expect(t.order.indexOf('showUi')).toBeLessThan(t.order.indexOf('cover:false'));
    });

    it('lets a slow confirm finish (up to 6 s) instead of leaving it mid-commit', async () => {
      let open = false;
      let waited = 0;
      let confirmedAt: number | undefined;
      const t = control(
        {
          open: vi.fn(async () => {
            open = true;
            return 0;
          }),
          isOpen: () => open,
          confirm: vi.fn(() => {
            confirmedAt = waited;
            return true;
          }),
        },
        {
          wait: async (ms: number) => {
            waited += ms;
            // The commit closes the editor 5 s after the confirm.
            if (open && confirmedAt !== undefined && waited - confirmedAt >= 5000) open = false;
          },
        },
      );
      await t.restore.restore(PAYLOAD);
      expect(t.editor.leave).not.toHaveBeenCalled();
      expect(t.order).toEqual(expect.arrayContaining(['showUi', 'unmute']));
    });

    it('on the time cap, gives up the hanging open and releases everything before the cover lifts', async () => {
      let rejectOpen: ((e: Error) => void) | undefined;
      const t = control(
        {
          open: vi.fn(
            () =>
              new Promise<number>((_, reject) => {
                rejectOpen = reject; // only `leave` ends it, like the real editor
              }),
          ),
          isOpen: () => true,
        },
        {
          capMs: 60,
          graceMs: 20,
          wait: () => new Promise((resolve) => setTimeout(resolve, 1)),
        },
      );
      (t.editor.leave as ReturnType<typeof vi.fn>).mockImplementation(() => {
        t.order.push('leave');
        rejectOpen?.(new Error('The character editor open was given up'));
        return '1 pending open(s) given up';
      });
      const started = Date.now();
      await t.restore.restore(PAYLOAD);
      expect(Date.now() - started).toBeLessThan(300);
      const cover = t.order.indexOf('cover:false');
      expect(t.order.indexOf('leave')).toBeGreaterThan(-1);
      expect(t.order.indexOf('leave')).toBeLessThan(cover);
      // The mirror is still open: the interface waits for it to close.
      expect(t.order).not.toContain('showUi');
      for (const fn of t.closers.splice(0)) fn();
      expect(t.order).toEqual(expect.arrayContaining(['showUi', 'unmute']));
    });

    it('still lifts the cover when leaving the editor throws', async () => {
      const t = control({
        leave: vi.fn(() => {
          throw new Error('scenario gone');
        }),
      });
      await t.restore.restore(PAYLOAD);
      expect(t.deps.cover).toHaveBeenLastCalledWith(false);
      // The mirror is still open: the interface waits for it to close.
      expect(t.order).not.toContain('showUi');
      t.closeNow();
      expect(t.order).toEqual(expect.arrayContaining(['showUi', 'unmute']));
    });
  });

  describe('waits for a settled world', () => {
    it('does not open the editor before the world is ready, the cover being up', async () => {
      let ready!: () => void;
      const order: string[] = [];
      const t = setup({
        cover: vi.fn((on: boolean) => void order.push(`cover:${on}`)),
        world: {
          wait: vi.fn(
            () =>
              new Promise<WorldReady>((resolve) => {
                ready = () => {
                  order.push('world ready');
                  resolve({ waitedMs: 4200, state: 'Hidden', player: true, capped: false });
                };
              }),
          ),
          state: () => 'Loading',
        },
      });
      t.deps.editor.open = vi.fn(async () => {
        order.push('open');
        return 0;
      });
      const done = t.restore.restore(PAYLOAD);
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(t.deps.editor.open).not.toHaveBeenCalled();
      expect(order).toEqual(['cover:true']);
      ready();
      await done;
      expect(order.slice(0, 3)).toEqual(['cover:true', 'world ready', 'open']);
    });

    it('goes on with the restore when the world wait hits its cap', async () => {
      const logs: string[] = [];
      const t = setup({
        log: (m) => void logs.push(m),
        world: {
          wait: vi.fn(async () => ({ waitedMs: 30_000, state: 'Loading', player: true, capped: true })),
          state: () => 'Loading',
        },
      });
      await t.restore.restore(PAYLOAD);
      expect(t.deps.editor.open).toHaveBeenCalledTimes(1);
      expect(logs.some((l) => l.includes('30000 ms') && l.includes('Loading'))).toBe(true);
    });

    it('logs the loading screen state at the start and when the open fails', async () => {
      const logs: string[] = [];
      const t = setup({
        log: (m) => void logs.push(m),
        world: {
          wait: vi.fn(async () => ({ waitedMs: 1000, state: 'Hidden', player: true, capped: false })),
          state: () => 'PreEnded',
        },
      });
      t.deps.editor.open = vi.fn(async () => {
        throw new Error('Timed out opening the character editor');
      });
      await t.restore.restore(PAYLOAD);
      expect(logs.some((l) => l.includes('restore started') && l.includes('PreEnded'))).toBe(true);
      expect(logs.some((l) => l.includes('open failed') && l.includes('PreEnded'))).toBe(true);
    });
  });

  describe('forced leave diagnostics', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('tries CloseMenu once when the mirror does not close within 3 s of a forced leave', async () => {
      const logs: string[] = [];
      const t = setup({
        log: (m) => void logs.push(m),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        editor: {
          open: vi.fn(async () => {
            throw new Error('Timed out opening the character editor');
          }),
          confirm: vi.fn(() => false),
          isOpen: () => true, // the mirror never leaves
          leave: vi.fn(() => 'mirror sent to idle'),
          whenClosed: () => {}, // OnLeaveScenario never fires
          closeMenu: vi.fn(() => 'mirror CloseMenu sent'),
        },
      });
      const done = t.restore.restore(PAYLOAD);
      await vi.advanceTimersByTimeAsync(2900);
      expect(t.deps.editor.leave).toHaveBeenCalledTimes(1);
      expect(t.deps.editor.closeMenu).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(t.deps.editor.closeMenu).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(40_000);
      await done;
      expect(t.deps.editor.closeMenu).toHaveBeenCalledTimes(1);
      expect(logs.some((l) => l.includes('mirror left: false'))).toBe(true);
      expect(logs.some((l) => l.includes('CloseMenu') && l.includes('mirror CloseMenu sent'))).toBe(true);
    });

    it('logs the mirror left, and does not try CloseMenu, when it closes after the forced leave', async () => {
      const logs: string[] = [];
      let open = true;
      let closer: (() => void) | undefined;
      const t = setup({
        log: (m) => void logs.push(m),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        editor: {
          open: vi.fn(async () => {
            throw new Error('Timed out opening the character editor');
          }),
          confirm: vi.fn(() => false),
          isOpen: () => open,
          leave: vi.fn(() => {
            setTimeout(() => {
              open = false;
              closer?.();
            }, 500);
            return 'mirror sent to idle';
          }),
          whenClosed: (fn) => {
            if (!open) fn();
            else closer = fn;
          },
          closeMenu: vi.fn(() => 'mirror CloseMenu sent'),
        },
      });
      const done = t.restore.restore(PAYLOAD);
      await vi.advanceTimersByTimeAsync(40_000);
      await done;
      expect(t.deps.editor.closeMenu).not.toHaveBeenCalled();
      expect(logs.some((l) => /mirror left: true \(\d+ ms\)/.test(l))).toBe(true);
    });
  });
});
