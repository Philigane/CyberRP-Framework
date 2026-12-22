type PartState = [pathHash: number, appearanceHash: number, enabled: boolean];

interface Viewer {
  id: number;
  emit(event: string, playerId: number, states: PartState[]): void;
}

export function remoteAppearance(viewers: () => Viewer[]) {
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  const players = new Map<number, Map<string, PartState>>();

  function drop(id: number) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    players.delete(id);
  }

  function changed(id: number, data: unknown) {
    if (!Array.isArray(data) || !Number.isInteger(id)) return;
    const parts = players.get(id) ?? new Map<string, PartState>();
    let valid = false;
    for (const group of data.slice(0, 3)) {
      if (!Array.isArray(group)) continue;
      if (!group.length) valid = true;
      for (const row of group) {
        if (!Array.isArray(row) || row.length !== 5) continue;
        const [type, enabled, path, app, mask] = row;
        if (![1, 2, 3].includes(type) || typeof enabled !== 'boolean'
          || !Number.isInteger(path) || !Number.isInteger(app) || !Number.isInteger(mask)) continue;
        parts.set(path + '|' + app, [path, app, enabled]);
        valid = true;
      }
    }
    if (!valid) return;
    players.set(id, parts);
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => {
      timers.delete(id);
      const states = [...parts.values()];
      for (const viewer of viewers()) {
        if (viewer.id !== id) viewer.emit('cyberrp:remoteAppearanceChanged', id, states);
      }
    }, 300));
  }
  return { changed, drop, stop: () => { for (const id of players.keys()) drop(id); } };
}
