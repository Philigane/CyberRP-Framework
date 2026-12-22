/**
 * Spike E0 — the creation puppet.
 *
 * The `puppet` console command spawns a ped in front of V and dresses it with
 * NEW components copied from V (body, head, hair, and one garment), then
 * applies one morph. V is never touched. Every step is logged, the failures
 * included: this is a developer tool, the findings go to section E0 of the
 * creation plan.
 *
 * Usage:
 * - `puppet` — spawns `Character.Player_Puppet_Base` and dresses it;
 * - `puppet <record>` — spawns another record (to find the empty NPC);
 * - `puppet spawn [record]` — spawns only, nothing is changed;
 * - `puppet list` — logs V's components and morph targets only;
 * - `puppet off` — despawns the puppet.
 */
import { mp } from './mp';

// A PlayerPuppet (`Character.Player_Puppet_Base`) is a first person rig and is
// not seen: the puppet starts from an NPC, whose body is seen from outside.
const DEFAULT_RECORD = 'Character.Judy';
const SPAWN_DISTANCE = 2;
const SPAWN_WAIT_MS = 8000;
const POLL_MS = 100;
const MORPH_DELAY_MS = 500;
const MORPH_RETRIES = 20;
const MORPH_RETRY_MS = 250;

import { attempt, componentsOf, copyOf, entityOf, hashOf, kindOf, morphTargetsOf, nameOf, pathOf, type AnyComponent, type Kind } from './puppet-components';

interface Copied {
  kind: Kind;
  name: string;
  component: AnyComponent;
}

export interface PuppetSpikeDeps {
  commands: { add(name: string, handler: (id: unknown, args: string[]) => void): void };
  log(message: string): void;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One line per component: name, class, kind, resource, appearance, chunk mask. */
function describe(component: AnyComponent): string {
  const kind = kindOf(component);
  const cls = attempt(() => String(component.GetClassName()));
  const parts = [`${nameOf(component)} [${cls.ok ? cls.value : '?'}] ${kind}`];
  if (kind === 'morph') parts.push(`morph ${hashOf(component.morphResource)} ${pathOf(component.morphResource)}`);
  if (kind === 'garment' || kind === 'skinned') parts.push(`mesh ${hashOf(component.mesh)} ${pathOf(component.mesh)}`);
  if (kind !== 'other') {
    const app = attempt(() => String(component.meshAppearance));
    const mask = attempt(() => String(component.chunkMask));
    parts.push(`app ${app.ok ? app.value : '?'}`, `mask ${mask.ok ? mask.value : '?'}`);
  }
  return parts.join(' | ');
}

export function registerPuppetSpike(deps: PuppetSpikeDeps): void {
  const say = (message: string) => deps.log(`CyberRP appearance: puppet — ${message}`);
  let handle = 0;

  const despawn = () => {
    if (!handle) return;
    const result = attempt(() => mp.local.despawnPed(handle));
    say(result.ok ? `despawned ${handle}` : `despawn failed: ${result.error}`);
    handle = 0;
  };

  const listV = (): AnyComponent[] => {
    const player = mp.game.GetPlayer() as unknown as AnyComponent;
    const components = componentsOf(player);
    say(`V has ${components.length} components`);
    for (const component of components) {
      const kind = kindOf(component);
      if (kind !== 'other') say(`  V ${describe(component)}`);
    }
    const morphs = morphTargetsOf(player);
    say(`V morph targets: ${morphs.length}`);
    for (const m of morphs.slice(0, 40)) say(`  morph ${m.region} / ${m.target} = ${m.weight}`);
    return components;
  };

  const run = async (record: string, stopAfterSpawn: boolean, addFirst = false) => {
    despawn();
    const vComponents = listV();
    const player = mp.game.GetPlayer() as unknown as AnyComponent;
    const at = player.GetWorldPosition();
    const forward = player.GetWorldForward();
    const yaw = Number(player.GetWorldYaw());
    const spawned = attempt(() =>
      mp.local.spawnPed(
        BigInt(mp.game.hashes.toTweakdbid(record)),
        BigInt(mp.game.hashes.toCname('default')),
        at.x + forward.x * SPAWN_DISTANCE,
        at.y + forward.y * SPAWN_DISTANCE,
        at.z,
        yaw + 180,
        false,
      ),
    );
    if (!spawned.ok || !spawned.value) {
      say(`1. spawn of ${record} failed: ${spawned.ok ? 'handle 0' : spawned.error}`);
      return;
    }
    handle = spawned.value;
    say(`1. spawn of ${record} asked, handle ${handle}`);

    let ped: AnyComponent | null = null;
    for (let waited = 0; waited < SPAWN_WAIT_MS && !ped; waited += POLL_MS) {
      await wait(POLL_MS);
      ped = entityOf(handle);
    }
    if (!ped) {
      say(`1. the ped never appeared after ${SPAWN_WAIT_MS} ms`);
      return;
    }
    const own = componentsOf(ped);
    say(`1. the ped is there with ${own.length} components`);
    const facts = [
      ['class', () => String(ped!.GetClassName())],
      ['is V', () => String(ped === player || String(ped!.GetEntityID().hash) === String(player.GetEntityID().hash))],
      ['ped id', () => String(ped!.GetEntityID().hash)],
      ['V id', () => String(player.GetEntityID().hash)],
      ['ped at', () => { const p = ped!.GetWorldPosition(); return `${p.x.toFixed(1)} ${p.y.toFixed(1)} ${p.z.toFixed(1)}`; }],
      ['V at', () => `${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.z.toFixed(1)}`],
      ['ped appearance', () => String(ped!.GetCurrentAppearanceName())],
    ] as const;
    for (const [label, read] of facts) {
      const r = attempt(read);
      say(`1. ${label}: ${r.ok ? r.value : `error ${r.error}`}`);
    }
    if (stopAfterSpawn) {
      say('1. spawn only: nothing is changed on the ped');
      return;
    }
    for (const component of own) say(`  ped ${describe(component)}`);

    // 2 + 4. New components holding V's body, head, hair and one garment.
    const copies: Copied[] = [];
    let garmentTaken = false;
    for (const source of vComponents) {
      const kind = kindOf(source);
      if (kind === 'other') continue;
      const name = nameOf(source);
      // V is seen in first person: its first person meshes (\fpp\) are not
      // shown on a ped seen from outside, they are left out. Every other body,
      // head and hair part is a skinned or morph component; only the first real
      // garment (a \garment\ mesh) is taken.
      const path = pathOf(kind === 'morph' ? source.morphResource : source.mesh);
      if (/fpp/i.test(path) || /fpp/i.test(name)) {
        say(`2. ${name} left out: first person mesh`);
        continue;
      }
      const wanted = kind === 'garment' ? !garmentTaken && path.includes('\\garment\\') : true;
      if (!wanted) continue;
      const copy = attempt(() => copyOf(source, kind));
      if (!copy.ok) {
        say(`2. copy of ${name} (${kind}) failed: ${copy.error}`);
        continue;
      }
      if (!copy.value) {
        say(`2. copy of ${name} (${kind}) skipped: empty resource`);
        continue;
      }
      if (kind === 'garment') garmentTaken = true;
      copies.push({ kind, name, component: copy.value });
    }
    say(`2. ${copies.length} new components: ${copies.map((c) => `${c.name}(${c.kind})`).join(', ')}`);

    // 3. The morph manager, or no morph is applied.
    const manager = attempt(() => new (mp.game as any).entMorphTargetManagerComponent());
    if (manager.ok) {
      (manager.value as AnyComponent).name = 'MorphTargetManager';
      say('3. morph manager created');
    } else {
      say(`3. morph manager creation failed: ${manager.error}`);
    }

    const list = [...copies.map((c) => c.component), ...(manager.ok ? [manager.value] : [])];
    if (addFirst) {
      // The meshes of the base NPC stay shown next to the copies: they are
      // turned off first (Toggle(false)), never removed.
      let hidden = 0;
      for (const component of own) {
        if (kindOf(component) === 'other' && !/ProxyMesh/i.test(nameOf(component))) continue;
        const r = attempt(() => component.Toggle(false));
        if (r.ok) hidden++;
        else say(`2. Toggle(false) ${nameOf(component)} failed: ${r.error}`);
      }
      say(`2. ${hidden} meshes of the base NPC turned off`);
      // `puppet add`: each new component is added with AddComponent first.
      let added = 0;
      for (const component of list) {
        const r = attempt(() => ped!.AddComponent(component as never));
        if (r.ok) added++;
        else say(`2. AddComponent ${nameOf(component)} failed: ${r.error}`);
      }
      say(`2. AddComponent done for ${added} of ${list.length}`);
    }
    const reassembled = attempt(() => ped.ReassembleWithComponents(list as never));
    say(reassembled.ok ? `2. ReassembleWithComponents done with ${list.length}` : `2. ReassembleWithComponents failed: ${reassembled.error}`);
    if (!reassembled.ok) {
      say('2. fallback: AddComponent one by one');
      for (const component of list) {
        const added = attempt(() => ped.AddComponent(component));
        if (!added.ok) say(`  AddComponent ${nameOf(component)} failed: ${added.error}`);
      }
    }

    await wait(MORPH_DELAY_MS);
    const after = entityOf(handle);
    if (!after) {
      say('the ped is gone after the reassemble');
      return;
    }
    const now = componentsOf(after);
    say(`after the reassemble the ped has ${now.length} components`);
    if (addFirst) {
      // The reassemble applies the appearance of the base NPC again: its
      // meshes are turned off after it, every mesh that is not one of the copies.
      const ours = new Set(copies.map((c) => c.name));
      let hidden = 0;
      for (const component of now) {
        const name = nameOf(component);
        if (ours.has(name)) continue;
        if (kindOf(component) === 'other' && !/ProxyMesh/i.test(name)) continue;
        const r = attempt(() => component.Toggle(false));
        if (r.ok) hidden++;
        else say(`  Toggle(false) ${name} failed: ${r.error}`);
      }
      say(`after the reassemble ${hidden} meshes of the base NPC turned off`);
    }
    for (const component of now) say(`  ped ${describe(component)}`);

    // 3. One morph: the first target of V, pushed to the other end.
    const morphs = morphTargetsOf(player);
    const pedMorphs = morphTargetsOf(after);
    say(`3. ped morph targets: ${pedMorphs.length}`);
    const pick = morphs.find((m) => m.target && m.region) ?? pedMorphs[0];
    if (!pick) {
      say('3. no morph target to apply: neither V nor the ped lists one');
      return;
    }
    const weight = pick.weight >= 0.5 ? 0 : 1;
    for (let tryIndex = 1; tryIndex <= MORPH_RETRIES; tryIndex++) {
      const applied = attempt(() => after.ApplyMorphTarget(pick.target, pick.region, weight) === true);
      if (applied.ok && applied.value) {
        say(`3. ApplyMorphTarget(${pick.target}, ${pick.region}, ${weight}) true at try ${tryIndex}`);
        return;
      }
      if (!applied.ok) say(`3. ApplyMorphTarget threw: ${applied.error}`);
      await wait(MORPH_RETRY_MS);
    }
    say(`3. ApplyMorphTarget(${pick.target}, ${pick.region}, ${weight}) still false after ${MORPH_RETRIES} tries`);
  };

  deps.commands.add('puppet', (_id, args) => {
    const first = (args ?? [])[0];
    if (first === 'off') return despawn();
    if (first === 'list') {
      listV();
      return;
    }
    // `puppet spawn [record]`: spawns only, to see whether the ped shows at all.
    const stopAfterSpawn = first === 'spawn';
    // `puppet add [record]`: AddComponent on each new component before the reassemble.
    const addFirst = first === 'add';
    const record = (stopAfterSpawn || addFirst ? (args ?? [])[1] : first) || DEFAULT_RECORD;
    say(`start with ${record}${stopAfterSpawn ? ' (spawn only)' : ''}`);
    run(record, stopAfterSpawn, addFirst).catch((error) => say(`stopped: ${String(error)}`));
  });
}
