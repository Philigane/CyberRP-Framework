import type { DoorView } from '../../../shared/doors';

export function createDoorPrompt(d: {
  target(): DoorView | undefined;
  position(): DoorView['position'] | undefined;
  range(): number;
  show(action: 'open' | 'close'): void;
  hide(): void;
  toggle(hash: string): void;
}) {
  let visible: 'open' | 'close' | undefined;
  function candidate() {
    const view = d.target();
    if (!view?.allowed) return;
    const p = d.position();
    const { x, y, z } = view.position;
    if (p && Math.hypot(x - p.x, y - p.y, z - p.z) <= d.range()) return view;
  }
  function clear() {
    if (visible) d.hide();
    visible = undefined;
  }
  return {
    clear,
    poll() {
      const door = candidate();
      if (!door) return clear();
      const action = door.state === 'closed' ? 'open' : 'close';
      if (visible !== action) d.show(action);
      visible = action;
    },
    press(fallback?: () => void) {
      const door = candidate();
      if (door) d.toggle(door.hash);
      else fallback?.();
    },
  };
}
