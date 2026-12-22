import { describe, expect, it, vi } from 'vitest';
import { createItpSettings, createThirdPersonSwitch, normalizeItpSettings } from '../src/itp-settings';
import { encodeItpSettings, itpDefaults } from '../../shared/itp-settings';

function harness(stored?: string) {
  const rows = new Map<string, string>(stored === undefined ? [] : [['itpSettings', stored]]);
  const published: string[] = [];
  const restarted: string[] = [];
  const module = createItpSettings({
    read: async (name) => rows.get(name),
    write: async (name, value) => { rows.set(name, value); },
    publish: (_key, value) => { published.push(value); },
    restart: (name) => { restarted.push(name); },
    log: () => {},
    restartDelayMs: 0,
  });
  return { module, rows, published, restarted };
}

describe('ITP settings', () => {
  it('publishes the defaults when nothing is stored', async () => {
    const h = harness();
    await h.module.load();
    expect(h.module.get()).toEqual(itpDefaults);
    expect(h.published).toEqual([encodeItpSettings(itpDefaults)]);
    expect(h.published[0]).toBe('v1;x=0.40;y=-1.50;z=1.50;fov=60;scannerFpp=0;lootAssist=1;sceneTpp=0;interactionTpp=0;elevatorTpp=0;alertTpp=0;cameraMotion=1;headLook=1;idleBreakAnim=1');
  });

  it('completes a partial stored value and clamps it', async () => {
    const h = harness(JSON.stringify({ fov: 500, headLook: false, junk: 1 }));
    await h.module.load();
    expect(h.module.get()).toEqual({ ...itpDefaults, fov: 110, headLook: false });
  });

  it('falls back to the defaults on unreadable JSON', async () => {
    const h = harness('{nope');
    await h.module.load();
    expect(h.module.get()).toEqual(itpDefaults);
  });

  it('saves, publishes and restarts cyberrp-itp once', async () => {
    vi.useFakeTimers();
    const h = harness();
    await h.module.set({ ...itpDefaults, x: 0.8 }, 'V');
    await h.module.set({ ...itpDefaults, x: 1 }, 'V');
    vi.runAllTimers();
    vi.useRealTimers();
    expect(JSON.parse(h.rows.get('itpSettings')!).x).toBe(1);
    expect(h.published.at(-1)).toContain('x=1.00');
    expect(h.restarted).toEqual(['cyberrp-itp']);
  });

  it('ignores non-numeric camera values', () => {
    expect(normalizeItpSettings({ x: 'far', y: Number.NaN })).toEqual(itpDefaults);
  });
});

describe('third person switch', () => {
  function sw(stored?: string, failRead = false) {
    const rows = new Map<string, string>(stored === undefined ? [] : [['itpThirdPerson', stored]]);
    const module = createThirdPersonSwitch({
      read: async (name) => { if (failRead) throw new Error('db'); return rows.get(name); },
      write: async (name, value) => { rows.set(name, value); },
      log: () => {},
    });
    return { module, rows };
  }

  it('is on when nothing is stored or the read fails', async () => {
    const a = sw();
    await a.module.load();
    expect(a.module.get()).toBe(true);
    const b = sw('false', true);
    await b.module.load();
    expect(b.module.get()).toBe(true);
  });

  it('loads a stored off and saves changes', async () => {
    const h = sw('false');
    await h.module.load();
    expect(h.module.get()).toBe(false);
    await h.module.set(true, 'V');
    expect(h.module.get()).toBe(true);
    expect(h.rows.get('itpThirdPerson')).toBe('true');
  });
});
