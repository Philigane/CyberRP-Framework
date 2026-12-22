import { interactions, type Place } from '../../../shared/interactions';

export function createSmoking(d: {
  seated(): Place | null;
  ready(): boolean;
  blocked(): boolean;
  props: { hold(record: string, slot: string): void; drop(): void };
  jump(tag: string): void;
  leave(): void;
}) {
  let active = false;
  let monitor: ReturnType<typeof setInterval> | undefined;
  function clear() {
    if (monitor) clearInterval(monitor);
    monitor = undefined;
    if (!active) return;
    active = false;
    d.props.drop();
  }
  function stop() {
    if (!active) return;
    clear();
    d.jump('exit');
    d.leave();
  }
  function start() {
    const place = d.seated();
    if (active || !place || !interactions.places[place.kind].smokeTag || !d.ready() || d.blocked()) return;
    try {
      d.props.hold('Items.crowd_cigarette_i_stick', 'AttachmentSlots.WeaponRight');
      d.jump('smoke');
      active = true;
      monitor = setInterval(() => { if (!d.ready() || !d.seated()) clear(); else if (d.blocked()) stop(); }, 250);
    } catch { d.props.drop(); }
  }
  return { start, stop, smoking: () => active, clear };
}
