import type { Guard } from './registry';

export function createGuard(state: {
  down?():boolean;
  characterLoaded(): boolean;
  loading(): boolean;
  route(): string;
  view(): Record<string, unknown>;
  gameMenuOpen(): boolean;
  capturing(): boolean;
  textFocus(): boolean;
}): Guard {
  return {
    allowed(action) {
      if (
        (state.down?.() && action.id!=='cyberrp:admin.menu' && action.id!=='cyberrp:death.abandon') ||
        !state.characterLoaded() ||
        state.loading() ||
        state.route() !== '/' ||
        state.gameMenuOpen() ||
        state.capturing() ||
        state.textFocus()
      )
        return false;
      const view = state.view();
      const open = [
        'showcase',
        'adminMenu',
        'emoteMenu',
        'inventoryMenu',
        'holoMap',
      ].filter((k) => view[k] === true);
      open.push(
        ...['jobs', 'trunk', 'uiMenu', 'keybinds', 'input'].filter(
          (k) => view[k] !== undefined && view[k] !== null && view[k] !== false,
        ),
      );
      return (
        open.length === 0 || (open.length === 1 && open[0] === action.toggles)
      );
    },
  };
}
