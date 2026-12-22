import type { MpClient } from '@cybermp/client-types';

const LIMIT = 30;
type PartState = [pathHash: number, appearanceHash: number, enabled: boolean];

function indexStates(rows: PartState[]) {
  const exact = new Map<string, boolean>();
  const uniform = new Map<number, boolean | undefined>();
  for (const [path, app, enabled] of rows) {
    exact.set(path + '|' + app, enabled);
    if (!uniform.has(path)) uniform.set(path, enabled);
    else if (uniform.get(path) !== enabled) uniform.set(path, undefined);
  }
  return { exact, uniform };
}

interface Generation {
  gameId: number;
  count: number;
  pending: Set<ReturnType<typeof setTimeout>>;
}

export function installRemoteReveal(mp: MpClient, log: (message: string) => void) {
  const generations = new Map<number, Generation>();
  const latest = new Map<number, ReturnType<typeof indexStates>>();
  const outside = new Set<number>();
  const g = mp.game;

  function currentEntity(id: number, state: Generation) {
    if (outside.has(id) || generations.get(id) !== state
      || mp.network.getPlayerGameId(id) !== state.gameId) return;
    return g.ScriptGameInstance.FindEntityByID(Object.assign(new g.entEntityID(), { hash: state.gameId }));
  }

  type ResourceRef = Parameters<typeof g.redResourceReferenceScriptToken.GetHash>[0];
  type MeshFields = { mesh: ResourceRef; morphResource: ResourceRef; meshAppearance: unknown };

  function applyStates(id: number, state: Generation) {
    const states = latest.get(id);
    if (!states) return;
    const entity = currentEntity(id, state);
    if (!entity) return;
    let toggled = 0;
    for (const c of entity.GetComponents()) {
      try {
        const cls = String(c.GetClassName());
        const morph = cls === 'entMorphTargetSkinnedMeshComponent';
        if (!morph && cls !== 'entSkinnedMeshComponent' && cls !== 'entGarmentSkinnedMeshComponent') continue;
        const mesh = c as typeof c & MeshFields;
        const ref = morph ? mesh.morphResource : mesh.mesh;
        const path = Number(BigInt(String(g.redResourceReferenceScriptToken.GetHash(ref))));
        if (!states.uniform.has(path)) continue;
        const app = Number(BigInt(String(g.hashes.toCname(String(mesh.meshAppearance)))));
        const enabled = states.exact.get(path + '|' + app) ?? states.uniform.get(path);
        if (enabled !== undefined && enabled !== c.IsEnabled()) {
          c.Toggle(enabled);
          toggled++;
        }
      } catch { /* A native component can disappear during reassembly. */ }
    }
    log('REVEAL states player=' + id + ' toggled=' + toggled);
  }

  function cancel(state: Generation) {
    for (const timer of state.pending) clearTimeout(timer);
    state.pending.clear();
  }

  function schedule(id: number, gameId: number, delay: number) {
    if (!gameId || outside.has(id)) return;
    const previous = generations.get(id);
    if (previous && previous.gameId !== gameId) cancel(previous);
    const state: Generation = previous?.gameId === gameId
      ? previous : { gameId, count: 0, pending: new Set() };
    generations.set(id, state);

    const timer = setTimeout(() => {
      state.pending.delete(timer);
      try {
        if (state.count >= LIMIT) return applyStates(id, state);
        const entity = currentEntity(id, state);
        if (!entity) return;
        const component = Object.assign(new g.entMeshComponent(), {
          mesh: BigInt('8581810313483429337'), meshAppearance: 'default', isEnabled: false,
        });
        const puppet = entity as unknown as {
          AddComponent(c: typeof component): void;
          ReassembleWithComponents(parts: (typeof component)[]): void;
        };
        puppet.AddComponent(component);
        if (++state.count === LIMIT) {
          log('REVEAL limit player=' + id);
        }
        puppet.ReassembleWithComponents([component]);
        const reconcile = setTimeout(() => {
          state.pending.delete(reconcile);
          try { applyStates(id, state); }
          catch (error) { log('REVEAL states player=' + id + ' ' + String(error)); }
        }, 500);
        state.pending.add(reconcile);
        log('REVEAL player=' + id + ' count=' + state.count);
      } catch (error) { log('REVEAL player=' + id + ' ' + String(error)); }
    }, delay);
    state.pending.add(timer);
  }

  mp.events.on('remotePlayerStreamIn', (id, gameId) => {
    outside.delete(id);
    schedule(id, gameId, 3000);
  });
  mp.events.onServer('cyberrp:remoteAppearanceChanged', (id: number, states: PartState[]) => {
    if (Array.isArray(states)) latest.set(id, indexStates(states));
    if (!outside.has(id)) schedule(id, mp.network.getPlayerGameId(id), 1000);
  });
  mp.events.on('remotePlayerStreamOut', id => {
    outside.add(id);
    const state = generations.get(id);
    if (state) cancel(state);
  });
  mp.events.on('resourceStop', () => {
    for (const state of generations.values()) cancel(state);
    generations.clear();
    latest.clear();
    outside.clear();
  });
}
