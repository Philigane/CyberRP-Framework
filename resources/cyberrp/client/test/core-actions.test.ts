import { describe, expect, it, vi } from 'vitest';
import { registerCoreActions } from '../src/keys/core-actions';

function setup() {
  const defs: { id: string; defaultKey: string | null; category: string; onPress(): void }[] = [];
  const registry = { register: vi.fn((_owner: string, def: (typeof defs)[number]) => { defs.push(def); return () => { defs.splice(defs.indexOf(def), 1); }; }) };
  const deps = {
    interact: vi.fn(), panel: vi.fn(), emotes: vi.fn(), quickAction: vi.fn(), admin: vi.fn(), third: vi.fn(),
    thirdRelease: vi.fn(), variant: vi.fn(), voice: vi.fn(), lock: vi.fn(), trunk: vi.fn(), keybinds: vi.fn(), showcase: vi.fn(),
  };
  const actions = registerCoreActions(registry as never, deps);
  return { defs, deps, actions };
}

describe('core key actions', () => {
  it('only registers the F12 showcase while admin access is held', () => {
    const { defs, deps, actions } = setup();
    const matches = () => defs.filter(d => d.id === 'cyberrp:ui.showcase');
    expect(matches()).toHaveLength(0);
    actions.adminAllowed(true);
    actions.adminAllowed(true);
    expect(matches()).toHaveLength(1);
    expect(matches()[0]).toMatchObject({ defaultKey: 'IK_F12', category: 'admin', toggles: 'showcase',
      label: { fr: 'Vitrine UI', en: 'UI showcase' } });
    matches()[0]!.onPress();
    expect(deps.showcase).toHaveBeenCalledOnce();
    actions.adminAllowed(false);
    expect(matches()).toHaveLength(0);
  });
  it('emotes.stop defaults to IK_H in the emotes category and calls quickAction', () => {
    const { defs, deps } = setup();
    const stop = defs.find((d) => d.id === 'cyberrp:emotes.stop')!;
    expect(stop).toMatchObject({ defaultKey: 'IK_H', category: 'emotes' });
    stop.onPress();
    expect(deps.quickAction).toHaveBeenCalledOnce();
  });

  it('no other core action defaults to IK_H', () => {
    const { defs } = setup();
    expect(defs.filter((d) => d.defaultKey === 'IK_H').map((d) => d.id)).toEqual(['cyberrp:emotes.stop']);
  });
});
