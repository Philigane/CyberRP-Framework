type Weapon = { item: unknown } | undefined;

export type VViewDeps = {
  activeWeapon(): Weapon;
  holster(): void;
  draw(item: unknown): void;
  stillEquipped(item: unknown): boolean;
  setMeta(on: boolean): void;
  thirdPersonAllowed(): boolean;
  /** the inventory is open and the screen (not the game) has the control */
  inScreenMode(): boolean;
  itpReady(): boolean;
  wait(ms: number): Promise<void>;
};

const POLL_MS = 100;
const HOLSTER_TIMEOUT_MS = 2000;
const REDRAW_DELAY_MS = 700;

export function createVView(deps: VViewDeps) {
  // desired state (set synchronously by the latest set call) and a token so older async work backs off
  let on = false;
  let token = 0;
  // weapon taken off for the view and not yet drawn again
  let held: unknown;
  let hasHeld = false;

  // cut by the mode or the permission while the player wanted it: comes back with the screen mode
  let suspended = false;

  // In screen mode the player cannot move, so the server's third person lock does not apply to the view.
  const allowed = () => deps.itpReady() && (deps.inScreenMode() || deps.thirdPersonAllowed());

  async function activate(mine: number) {
    const weapon = deps.activeWeapon();
    if (weapon) {
      held = weapon.item;
      hasHeld = true;
      deps.holster();
      for (let waited = 0; waited < HOLSTER_TIMEOUT_MS && deps.activeWeapon(); waited += POLL_MS) {
        await deps.wait(POLL_MS);
        if (token !== mine) return;
      }
    }
    if (token !== mine) return;
    deps.setMeta(true);
  }

  async function deactivate(mine: number) {
    deps.setMeta(false);
    if (!hasHeld) return;
    const item = held;
    await deps.wait(REDRAW_DELAY_MS);
    if (token !== mine) return; // a newer set took over and keeps the weapon to give back later
    hasHeld = false;
    held = undefined;
    if (deps.stillEquipped(item)) deps.draw(item);
  }

  async function set(next: boolean) {
    suspended = false;
    if (next === on) return;
    if (next && !allowed()) return;
    on = next;
    const mine = ++token;
    if (!next) return deactivate(mine);
    try {
      await activate(mine);
    } catch (error) {
      if (token === mine) await rollBack();
      throw error;
    }
  }

  // A game call failed while turning on: leave the world as it was so a later set(true) starts clean.
  async function rollBack() {
    on = false;
    const item = held;
    const away = hasHeld;
    hasHeld = false;
    held = undefined;
    try { deps.setMeta(false); } catch { /* best effort */ }
    try {
      if (away && !deps.activeWeapon() && deps.stillEquipped(item)) deps.draw(item);
    } catch { /* best effort */ }
  }

  function cut() {
    const done = set(false);
    suspended = true;
    return done;
  }

  return {
    allowed,
    set,
    isOn: () => on,
    /** The server's third person permission changed: only the game mode (V can move) loses the view. */
    permissionChanged(isAllowed: boolean): Promise<void> | undefined {
      if (!isAllowed && on && !deps.inScreenMode()) return cut();
    },
    /** The inventory switched between the screen and the game (CTRL): the view follows the lock. */
    modeChanged(mode: 'screen' | 'game'): Promise<void> | undefined {
      if (mode === 'game') {
        if (on && !deps.thirdPersonAllowed()) return cut();
        return;
      }
      if (suspended) { suspended = false; return set(true); }
    },
  };
}
