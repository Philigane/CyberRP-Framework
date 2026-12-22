import type { MpClient } from '@cybermp/client-types';
import type { HolsterReport, HolsterState } from '../../server/src/rpc/holster-schema';
import { slotLocal } from './holster-math';
import { holsterBinding, type HolsterBinding, holsterTransform, type HolsterTransform, puppetBinding } from './holster-placement';

// Native reassembly and resource setters are absent from the declarations.
type Native = Record<string, any>;
type Mesh = HolsterReport['weapons'][number]['meshes'][number];
interface Copy extends HolsterBinding {
  name: string;
  weapon: number;
  mesh: Mesh;
  transform: HolsterTransform;
  live?: Native;
  visible?: boolean;
}
interface Puppet {
  gameId: number;
  copies: Copy[];
  names: Map<string, string>;
  slots: Map<string, Native>;
  signature: string;
  checked: number;
}

const prefix = 'cyberrp_holster_remote_';
function pose(p: Native, q: Native): HolsterTransform {
  return [p.x, p.y, p.z, q.i, q.j, q.k, q.r];
}

export function installRemoteHolster(mp: MpClient, log: (message: string) => void) {
  const reports = new Map<number, HolsterReport>();
  const puppets = new Map<number, Puppet>();
  const streamedOut = new Set<number>();
  const g = mp.game;
  let counter = 0;
  const say = (message: string) => { try { log('HOLSTER remote ' + message); } catch { /* keep polling */ } };
  const safe = (fn: () => void) => { try { fn(); } catch (error) { say(String(error)); } };
  function resolve(id: number) {
    if (streamedOut.has(id)) return;
    const gameId = mp.network.getPlayerGameId(id);
    if (!gameId) return;
    const entity = g.ScriptGameInstance.FindEntityByID(Object.assign(new g.entEntityID(), { hash: gameId }));
    if (entity) return { gameId, entity: entity as unknown as Native };
  }
  let follower: ReturnType<typeof setInterval> | undefined;
  const following = new Set<number>();

  function track(id: number, active: boolean) {
    if (active) following.add(id);
    else following.delete(id);
    if (following.size && follower === undefined) {
      follower = setInterval(() => {
        for (const player of following) safe(() => follow(player));
      }, 16);
    } else if (!following.size && follower !== undefined) {
      clearInterval(follower);
      follower = undefined;
    }
  }

  function forget(id: number) {
    track(id, false);
    puppets.delete(id);
  }

  function follow(id: number) {
    const state = puppets.get(id);
    const current = resolve(id);
    if (!state || !current || current.gameId !== state.gameId) { forget(id); return; }
    const entity = current.entity;
    const origin = pose(entity.GetWorldPosition(), entity.GetWorldOrientation());
    for (const copy of state.copies) {
      if (!copy.visible || !copy.live) continue;
      const slot = state.slots.get(copy.bindName);
      if (!slot) continue;
      const [ok, world] = slot.GetSlotTransform(copy.slotName);
      if (!ok || !world) continue;
      const point = pose(g.WorldPosition.ToVector4(world.Position), world.Orientation);
      const [x, y, z, i, j, k, r] = slotLocal(origin, point, copy.transform);
      copy.live.SetLocalTransform(
        Object.assign(new g.Vector4(), { x, y, z, w: 1 }),
        Object.assign(new g.Quaternion(), { i, j, k, r }),
      );
    }
  }

  function show(id: number, state: Puppet, report?: HolsterReport) {
    for (const copy of state.copies) {
      const visible = !!report && copy.weapon !== report.drawn && state.slots.has(copy.bindName);
      if (copy.live && copy.visible !== visible) {
        copy.live.Toggle(visible);
        copy.visible = visible;
      }
    }
    track(id, state.copies.some(copy => !!copy.live && copy.visible));
  }

  function reacquire(components: Native[], state: Puppet) {
    const available = new Map<string, Native>();
    state.slots.clear();
    for (const component of components) {
      if (!component) continue;
      const name = String(component.name);
      if (component.IsA('entSlotComponent')) state.slots.set(name, component);
      else if (name.startsWith(prefix)) available.set(name, component);
    }
    for (const copy of state.copies) {
      // In game, names of added components read back empty after reassembly: keep the handle we created.
      const found = available.get(copy.name) ?? copy.live;
      // Reassembly can reset visibility even if the native wrapper survives.
      if (found !== copy.live || !copy.visible) copy.visible = undefined;
      copy.live = found;
      available.delete(copy.name);
    }
    for (const unused of available.values()) unused.Toggle(false);
  }

  function sync(id: number) {
    const current = resolve(id);
    if (!current) { forget(id); return; }
    if (puppets.get(id)?.gameId !== current.gameId) forget(id);
    const report = reports.get(id);
    let state = puppets.get(id);
    if (!state) {
      if (!report) return;
      state = { gameId: current.gameId, copies: [], slots: new Map(), names: new Map(), signature: '', checked: 0 };
      puppets.set(id, state);
    }
    const signature = JSON.stringify(report?.weapons ?? []);
    const changed = signature !== state.signature;
    if (!changed && Date.now() - state.checked < 1000) {
      show(id, state, report);
      return;
    }
    state.checked = Date.now();
    const entity = current.entity;
    const components: Native[] = entity.GetComponents();
    const slotNames = components.filter(c => c?.IsA('entSlotComponent')).map(c => String(c.name));
    const previous = new Map(state.copies.map(copy => [copy.name, copy]));
    const copies: Copy[] = [];
    const occurrences = new Map<string, number>();
    for (const [weapon, w] of (report?.weapons ?? []).entries()) {
      const transform = holsterTransform(w.family, w.kind, w.slot);
      if (!transform) continue;
      const binding = puppetBinding(holsterBinding(w.slot), slotNames);
      for (const mesh of w.meshes) {
        // Identical meshes can be worn twice. Offsets and slots may change independently.
        const material = JSON.stringify([mesh.hash, mesh.appearance, mesh.mask]);
        const ordinal = occurrences.get(material) ?? 0;
        occurrences.set(material, ordinal + 1);
        const key = material + ordinal;
        let name = state.names.get(key);
        if (!name) {
          name = prefix + (++counter);
          state.names.set(key, name);
        }
        const old = previous.get(name);
        copies.push({ name, weapon, mesh, transform, ...binding, live: old?.live, visible: old?.visible });
      }
    }
    state.copies = copies;
    state.signature = signature;
    reacquire(components, state);
    const fresh = copies.filter(copy => !copy.live);
    if (fresh.length) {
      if (!changed) say('rebuilt after vanish player=' + id);
      const made = fresh.map(copy => {
        const c: Native = new g.entMeshComponent();
        c.name = copy.name;
        c.mesh = BigInt(copy.mesh.hash);
        c.meshAppearance = copy.mesh.appearance;
        c.chunkMask = BigInt(copy.mesh.mask);
        entity.AddComponent(c);
        copy.live = c;
        return c;
      });
      entity.ReassembleWithComponents(made);
      reacquire(entity.GetComponents(), state);
      fresh.forEach((copy, i) => { copy.live ??= made[i]; });
      say('copies built player=' + id + ' count=' + made.length);
    }
    show(id, state, report);
  }
  function update(state: HolsterState) {
    if (state.playerId === mp.network.getLocalPlayerId()) return;
    say('report received player=' + state.playerId + ' records=' + (state.report?.weapons.map(w => w.record).join(',') ?? '') +
      ' slots=' + (state.report?.weapons.map(w => w.slot).join(',') ?? '') + ' drawn=' + (state.report?.drawn ?? null));
    if (state.report?.weapons.length) reports.set(state.playerId, state.report);
    else reports.delete(state.playerId);
    safe(() => sync(state.playerId));
  }
  function reset() {
    reports.clear();
    for (const [id, state] of puppets) {
      safe(() => {
        const current = resolve(id);
        if (current?.gameId === state.gameId) {
          reacquire(current.entity.GetComponents(), state);
          show(id, state);
        }
      });
      forget(id);
    }
  }
  const timer = setInterval(() => {
    for (const id of new Set([...reports.keys(), ...puppets.keys()])) safe(() => sync(id));
  }, 500);
  mp.events.on('remotePlayerStreamOut', (id) => { streamedOut.add(id); forget(id); });
  mp.events.on('remotePlayerStreamIn', (id) => { streamedOut.delete(id); safe(() => sync(id)); });
  mp.events.on('resourceStop', () => { clearInterval(timer); reset(); });
  return { update, reset };
}
