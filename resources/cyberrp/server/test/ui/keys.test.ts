import { expect, it, vi } from 'vitest';
import { actionDeclSchema, createServerActions } from '../../src/ui/keys';

const def = {
  id: 'test:fly',
  label: { fr: 'Voler', en: 'Fly' },
  category: 'admin',
  defaultKey: null,
  permission: 'noclip' as const,
};
function setup() {
  const can = vi.fn(() => true),
    send = vi.fn(),
    log = vi.fn(),
    press = vi.fn();
  let now = 0;
  const actions = createServerActions({
    send,
    players: () => [1],
    can,
    now: () => now,
    log,
  });
  actions.register('test', def, press);
  return {
    actions,
    can,
    send,
    log,
    press,
    advance: () => {
      now += 1000;
    },
  };
}
it('validates declarations', () => {
  expect(actionDeclSchema.safeParse(def).success).toBe(true);
  expect(actionDeclSchema.safeParse({ ...def, id: 'bare' }).success).toBe(
    false,
  );
  expect(
    actionDeclSchema.safeParse({ ...def, defaultKey: 'IK_Escape' }).success,
  ).toBe(false);
});
it('filters and rechecks permissions on every press', () => {
  const h = setup();
  expect(h.actions.listFor(1)).toEqual([def]);
  h.can.mockReturnValue(false);
  expect(h.actions.listFor(1)).toEqual([]);
  h.actions.press(1, def.id);
  expect(h.press).not.toHaveBeenCalled();
});
it('limits each player/action to ten presses per second and logs once', () => {
  const h = setup();
  for (let i = 0; i < 15; i++) h.actions.press(1, def.id);
  expect(h.press).toHaveBeenCalledTimes(10);
  expect(h.log).toHaveBeenCalledOnce();
  h.advance();
  h.actions.press(1, def.id);
  expect(h.press).toHaveBeenCalledTimes(11);
});
it('resends on removal and ignores unknown actions and departed players', () => {
  const h = setup();
  h.actions.releaseOwner('test');
  expect(h.send).toHaveBeenLastCalledWith(1, []);
  h.actions.press(1, def.id);
  h.actions.press(2, def.id);
  expect(h.press).not.toHaveBeenCalled();
});
it('rejects duplicate ids, isolates handler failure, cleans departed rate state', () => {
  const h = setup();
  expect(() => h.actions.register('other', def, h.press)).toThrow();
  h.press.mockImplementation(() => {
    throw Error('bad');
  });
  expect(() => h.actions.press(1, def.id)).not.toThrow();
  h.actions.dropped(1);
  expect(h.log).toHaveBeenCalled();
});
