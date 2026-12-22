import type { DoorState, DoorView } from '../../../shared/doors';
import type { DoorService } from './service';

export function wireDoors(d: {
  service: DoorService;
  ids(): number[];
  send(id: number, items: DoorView[]): void;
  emit(event: { hash: string; state: DoorState; by: number | null }): void;
  notify(id: number, key: string, success: boolean): void;
}) {
  const sync = (id: number) => d.send(id, d.service.viewFor(id));
  const broadcast = () => d.ids().forEach(sync);
  d.service.onChange((event) => {
    broadcast();
    if (event) d.emit(event);
  });
  return {
    sync,
    broadcast,
    async toggle(id: number, hash: string) {
      const result = await d.service.toggle(id, hash);
      const key = result.ok
        ? result.state === 'open'
          ? 'doors.opened'
          : 'doors.closed'
        : result.reason === 'far'
          ? 'doors.far'
          : 'doors.denied';
      d.notify(id, key, result.ok);
      return result;
    },
  };
}
