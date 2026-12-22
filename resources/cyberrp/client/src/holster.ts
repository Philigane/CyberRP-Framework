import generatedMeshes from '../../shared/holster-meshes.json';
import generatedTypes from '../../shared/holster-types.json';
import type { HolsterReport } from '../../server/src/rpc/holster-schema';
import { inventoryMirror } from './rpc/inventory';
import type { Mirror } from '../../server/src/inventory/mirror';
import { HOLSTER_CHOICES, HOLSTER_DEFAULT, type HolsterSlot } from '../../server/src/inventory/holster';
import type { MpClient } from '@cybermp/client-types';
import type { entMeshComponent, gameItemID } from '@cybermp/client-types/game';
import { gamedataEquipmentArea, gamedataItemType } from '@cybermp/client-types/enums';
import { HOLSTER_CHEST, HOLSTER_HIPS, holsterBinding, type HolsterBinding, HOLSTER_KINDS, HOLSTER_KIND_FAMILIES, HOLSTER_ITEM_TYPES, HOLSTER_KIND_TRANSFORMS, holsterTransform, type HolsterKind, placeHolsterWeapons, type HolsterFamily, type HolsterPlacement, type HolsterTransform } from './holster-placement';

import { rotateLocal } from './holster-frame';

// RTTI exposes reassembly and bigint resource setters absent from the declarations.
type Native = Record<string, any>;
interface Mesh { hash: string; appearance: string; mask: string }
interface Weapon { key: string; record: string; family: HolsterFamily; kind: HolsterKind; preferred?: HolsterSlot }
interface Copy extends HolsterBinding { weapon: string; mesh: Mesh; transform: HolsterTransform; live?: entMeshComponent; visible?: boolean }
const STORAGE_KEY = 'cyberrp:holsterMeshes';
const ALL_BITS = '18446744073709551615';
const json = (v: unknown) => JSON.stringify(v, (_k, value) => typeof value === 'bigint' ? String(value) : value);
const recordName = (id: gameItemID): string => {
  try { const name: unknown = JSON.parse(json(id.id)); return typeof name === 'string' ? name : String(id.id); }
  catch { return String(id.id); }
};
const itemKey = (id: gameItemID) => json({ id: id.id, rngSeed: id.rngSeed, uniqueCounter: id.uniqueCounter });
const uint64 = (value: unknown): string => {
  const n = BigInt(String(value));
  if (n < 0n || n > 18446744073709551615n) throw new Error('invalid uint64');
  return String(n);
};

export function installHolster(mp: MpClient, log: (message: string) => void, active: () => boolean, familiesChanged?: (map: Record<string, HolsterFamily>) => void, reportChanged?: (report: HolsterReport) => void) {
  let lastReport = '';
  function report(value: HolsterReport) {
    const next = JSON.stringify(value);
    if (next === lastReport) return;
    lastReport = next;
    safe('report changed', () => reportChanged?.(value));
  }
  const emptyReport = () => report({ weapons: [], drawn: null });
  let mirrorWeapons: Mirror['weapons'] = [];
  let receivedMirror = false;
  let ownedRecords: Mirror['owned'] = [];
  const unsubscribe = inventoryMirror.subscribe(mirror => { mirrorWeapons = mirror.weapons; ownedRecords = mirror.owned ?? []; receivedMirror = true; });
  const seenFamilies: Record<string, HolsterFamily> = {};
  const g = mp.game;
  const reported = new Set<string>();
  const say = (message: string) => { try { log('HOLSTER ' + message); } catch { /* logger must not break polling */ } };
  const once = (message: string) => { if (!reported.has(message)) { reported.add(message); say(message); } };
  const safe = <T>(label: string, fn: () => T): T | undefined => {
    try { return fn(); } catch (e) { once(label + ': ' + String(e)); return undefined; }
  };
  // Copies made while ITP renders the player stay invisible until the next camera change,
  // so every owned weapon is prepared ahead of time while V is in first person.
  const firstPerson = () => {
    try { return mp.meta.getGlobalMeta<boolean>('cyberrp:itpEnabled') === false; } catch { return false; }
  };
  const PREWARM_BATCH = 60;
  // 500 pooled copies crashed the game (2026-12-04); stay well below.
  const PREWARM_BUDGET = 200;
  const classified = new Map<string, { family: HolsterFamily; kind: HolsterKind } | null>();
  // Item types of owned records, read from the game inventory (TweakDBInterface.GetItemRecord
  // is not callable here at runtime). A record the game does not hold yet is retried later.
  const ownedTypes = (): Map<string, number> => {
    const types = new Map<string, number>();
    const player = g.GetPlayerObject();
    if (!player) return types;
    const [ok, list] = g.ScriptGameInstance.GetTransactionSystem().GetItemList(player);
    if (!ok || !list) return types;
    for (const data of list) safe('read owned item type', () => {
      const type = Number(data.GetItemType());
      if (Number.isFinite(type)) types.set(recordName(data.GetID()), type);
    });
    return types;
  };
  // Unequipped weapons are not in the game inventory: their type comes from the generated table.
  const tableTypes: Readonly<Record<string, string>> = generatedTypes;
  const tableType = (record: string): number | undefined => {
    const name = Object.prototype.hasOwnProperty.call(tableTypes, record) ? tableTypes[record] : undefined;
    const value = name === undefined ? undefined : (gamedataItemType as unknown as Record<string, number>)[name];
    return typeof value === 'number' ? value : undefined;
  };
  const classify = (record: string, types: () => Map<string, number>) => {
    if (!classified.has(record)) {
      const type = tableType(record) ?? types().get(record);
      if (type === undefined) return undefined;
      const found = HOLSTER_ITEM_TYPES.get(type);
      classified.set(record, found ?? null);
      if (!found) once('prewarm skips ' + record + ' (not a holstered weapon type)');
    }
    return classified.get(record) ?? undefined;
  };
  let ownedSummary = '';
  // Keep the shipped seed separate: only actual runtime captures are persisted.
  const table: Readonly<Record<string, readonly Mesh[]>> = generatedMeshes;
  const cache = new Map<string, Mesh[]>();
  const meshesFor = (record: string): readonly Mesh[] | undefined => cache.get(record) ??
    (Object.prototype.hasOwnProperty.call(table, record) ? table[record] : undefined);
  say('loaded ' + Object.keys(table).length + ' records from generated table');
  safe('load cache', () => {
    let saved: unknown = JSON.parse(mp.localStorage.get(STORAGE_KEY) || '{}');
    if (typeof saved === 'string') saved = JSON.parse(saved);
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
    for (const [record, value] of Object.entries(saved)) {
      if (!Array.isArray(value) || !value.length) continue;
      const meshes: Mesh[] = [];
      for (const m of value) {
        if (!m || typeof m.hash !== 'string' || typeof m.appearance !== 'string' || typeof m.mask !== 'string') continue;
        const valid = safe('invalid cached mesh', () => ({ hash: uint64(m.hash), appearance: m.appearance as string, mask: uint64(m.mask) }));
        if (valid && valid.hash !== '0') meshes.push(valid);
      }
      if (meshes.length === value.length) cache.set(record, meshes);
    }
  });
  say('loaded ' + cache.size + ' records from mp.localStorage');
  const persist = () => safe('save cache', () => { mp.localStorage.set(STORAGE_KEY, json(Object.fromEntries(cache))); mp.localStorage.save(); });
  let enabled = true;
  let owner: ReturnType<typeof g.GetPlayerObject> | undefined;
  let ownerId = '';
  let copies: Copy[] = [];
  let placements: HolsterPlacement<Weapon>[] = [];
  let signature = '';
  let wheelRead = '';
  let generation = 0;
  let counter = 0;
  let settling = false;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;
  let lastCheck = 0;
  const knownHashes = new Set<string>([...Object.values(table), ...cache.values()].flatMap(meshes => meshes.map(m => m.hash)));
  const components = (entity: Native): Native[] => entity.GetComponents().filter(Boolean);
  const overrides = new Map<string, HolsterTransform>();
  // Kind corrections (live or baked) take precedence over family tuning.
  const tunedTransform = (family: HolsterFamily, kind: HolsterKind, slot: HolsterSlot) =>
    overrides.get(kind + '.' + slot) ?? HOLSTER_KIND_TRANSFORMS[kind]?.[slot]
    ?? overrides.get(family + '.' + slot) ?? holsterTransform(family, kind, slot);
  const sameBinding = (a: Native | undefined, b: HolsterBinding) =>
    String(a?.bindName) === b.bindName && String(a?.slotName) === b.slotName;
  const tuneLog = (key: string, t: HolsterTransform) =>
    say('tune ' + key + ' = [' + t.map(n => n.toFixed(4)).join(', ') + ']');
  function measureFrames() {
    const player = g.GetPlayerObject();
    if (!player) { say('frame no player'); return; }
    const slots = components(player).filter(c => c.IsA('entSlotComponent'));
    for (const binding of [HOLSTER_CHEST, HOLSTER_HIPS]) {
      const key = binding.bindName + '/' + binding.slotName;
      try {
        const component = slots.find(c => String(c.name) === binding.bindName);
        if (!component) throw new Error('slot component missing');
        const [ok, world] = component.GetSlotTransform(binding.slotName);
        if (!ok) throw new Error('slot transform unavailable');
        const p = g.WorldPosition.ToVector4(world.Position);
        const q = world.Orientation;
        const t: HolsterTransform = [p.x, p.y, p.z, q.i, q.j, q.k, q.r];
        if (!t.every(Number.isFinite) || Math.hypot(q.i, q.j, q.k, q.r) === 0) throw new Error('invalid world transform');
        say('frame ' + key + ' world=' + json(t));
      } catch (e) { say('frame ' + key + ': ' + String(e)); }
    }
  }
  const meshHash = (c: Native) => String(g.redResourceReferenceScriptToken.GetHash(c.mesh));
  const matches = (c: Native) => safe('inspect component', () =>
    (c.IsA('entMeshComponent') || c.IsA('entSkinnedMeshComponent')) && knownHashes.has(meshHash(c)) &&
    [HOLSTER_CHEST, HOLSTER_HIPS].some(binding => sameBinding(c.parentTransform, binding))) === true;
  const liveCopies = () => owner ? components(owner).filter(matches) : [];
  function clear() {
    generation++;
    if (settleTimer !== undefined) clearTimeout(settleTimer);
    settleTimer = undefined;
    settling = false;
    safe('clear copies', () => {
      for (const c of liveCopies()) {
        safe('hide pooled copy', () => c.Toggle(false));
      }
    });
    copies = [];
    signature = '';
  }
  function transform(c: entMeshComponent, t: HolsterTransform) {
    const v = new g.Vector4(); [v.x, v.y, v.z] = t; v.w = 1;
    const q = new g.Quaternion(); [q.i, q.j, q.k, q.r] = t.slice(3) as [number, number, number, number];
    c.SetLocalTransform(v, q);
  }
  // Match by hash + existing binding, then baked position to separate identical item meshes.
  // Custom CNames read back empty and cannot identify our components.
  function reacquire(targets = copies): boolean {
    const available = liveCopies();
    for (const copy of targets) {
      const found = available.find(c => safe('match baked transform', () => {
        if (meshHash(c) !== copy.mesh.hash || !sameBinding(c.parentTransform, copy)) return false;
        const p = c.GetLocalPosition(); const q = c.GetLocalOrientation();
        const t = copy.transform;
        // q and -q represent the same rotation. Never reuse a different slot.
        const rotation = Math.min(
          (q.i-t[3])**2 + (q.j-t[4])**2 + (q.k-t[5])**2 + (q.r-t[6])**2,
          (q.i+t[3])**2 + (q.j+t[4])**2 + (q.k+t[5])**2 + (q.r+t[6])**2);
        return (p.x-t[0])**2 + (p.y-t[1])**2 + (p.z-t[2])**2 <= 1e-6 && rotation <= 1e-6;
      }) === true);
      if (copy.live !== found) copy.visible = undefined;
      copy.live = found as entMeshComponent | undefined;
      if (found) available.splice(available.indexOf(found), 1);
    }
    hideUnused();
    return targets.every(c => c.live !== undefined);
  }
  function hideUnused(pool = liveCopies()) {
    const assigned = new Set(copies.map(c => c.live));
    for (const c of pool) if (!assigned.has(c as entMeshComponent)) safe('hide pooled copy', () => c.Toggle(false));
  }
  const status = () => say('live copies ' + copies.filter(c => c.live).length + '/' + copies.length + '; pool size ' + liveCopies().length);
  function visibility() {
    if (!owner) return;
    const drawn = g.ScriptedPuppet.GetActiveWeapon(owner);
    const key = drawn ? itemKey(drawn.GetItemID()) : '';
    for (const copy of copies) {
      const visible = copy.weapon !== key;
      if (copy.live && copy.visible !== visible) safe('toggle copy', () => { copy.live!.Toggle(visible); copy.visible = visible; });
    }
  }
  function build(nextSignature: string) {
    clear();
    if (!owner) return;
    for (const p of placements) {
      const t = tunedTransform(p.family, p.kind, p.slot);
      const binding = holsterBinding(p.slot);
      if (t) for (const mesh of meshesFor(p.record) ?? []) copies.push({ weapon: p.key, mesh, transform: t, ...binding });
    }
    reacquire();
    const fresh = copies.filter(copy => !copy.live);
    signature = nextSignature;
    if (fresh.length && !firstPerson()) {
      for (const record of new Set(placements.filter(p => fresh.some(c => c.weapon === p.key)).map(p => p.record)))
        once('created in third person, visible after next camera change: ' + record);
    }
    createCopies(fresh);
  }
  // Prewarm shares construction/settling with builds but never changes their signature.
  // (record, slot) pairs whose copies exist in the pool; reset when copies vanish.
  const prewarmed = new Set<string>();
  function prewarm(wheel: Weapon[]) {
    const targets: Copy[] = [];
    const seen = new Set<string>();
    const records = new Set<string>();
    const owned: Weapon[] = [...wheel];
    let skipped = 0;
    let types: Map<string, number> | undefined;
    const lookup = () => types ??= safe('list owned items', ownedTypes) ?? new Map();
    const bag = [...mirrorWeapons.map(m => ({ item: m.item, holster: m.holster })), ...ownedRecords];
    for (const { item: record, holster } of bag) {
      if (owned.some(w => w.record === record)) continue;
      const c = classify(record, lookup);
      if (!c || !meshesFor(record)?.length) { skipped++; continue; }
      seenFamilies[record] ??= c.family;
      owned.push({ key: 'owned:' + record, record, family: c.family, kind: c.kind, preferred: holster ?? undefined });
    }
    const ready = new Set(owned.filter(w => meshesFor(w.record)?.length).map(w => w.record)).size;
    const summary = 'prewarm owned: ' + ready + ' records ready, ' + skipped + ' skipped';
    if (summary !== ownedSummary) { ownedSummary = summary; say(summary); }
    const room = Math.min(PREWARM_BATCH, PREWARM_BUDGET - liveCopies().length);
    // Wheel weapons get every spot; a bag weapon only the spots placement would give it
    // if it replaced one of the wheel weapons (or filled a free wheel slot).
    const spots = (w: Weapon): HolsterSlot[] => {
      if (!w.key.startsWith('owned:')) return HOLSTER_CHOICES[w.family];
      const found = new Set<HolsterSlot>();
      for (let i = 0; i <= Math.min(wheel.length, 2); i++) {
        const trial = [...wheel]; trial[i] = w;
        const slot = placeHolsterWeapons(trial).find(p => p.key === w.key)?.slot;
        if (slot) found.add(slot);
      }
      return found.size ? [...found] : [HOLSTER_DEFAULT[w.family]];
    };
    // Under the budget, bag weapons come before alternative spots of the wheel weapons.
    const candidates = [...owned.filter(w => w.key.startsWith('owned:')), ...owned.filter(w => !w.key.startsWith('owned:'))]
      .flatMap(w => spots(w).map(slot => ({ w, slot })));
    for (const { w, slot } of candidates) {
      {
        const count = meshesFor(w.record)?.length ?? 0;
        if (!count) continue;
        if (targets.length + count > room) continue;
        const key = json([w.record, slot]);
        if (seen.has(key) || prewarmed.has(key)) continue;
        seen.add(key);
        const t = tunedTransform(w.family, w.kind, slot);
        const binding = holsterBinding(slot);
        if (t) for (const mesh of meshesFor(w.record) ?? []) targets.push({ weapon: w.key, mesh, transform: t, ...binding });
      }
    }
    if (!targets.length) { if (room <= 0) once('prewarm budget reached (' + PREWARM_BUDGET + ' copies)'); return; }
    reacquire(targets);
    for (const key of seen) prewarmed.add(key);
    const fresh = targets.filter(copy => !copy.live);
    if (!fresh.length) return;
    for (const w of owned) if (fresh.some(copy => copy.weapon === w.key)) records.add(w.record);
    say('prewarm ' + fresh.length + ' copies for ' + [...records].join(', '));
    createCopies(fresh);
  }
  function createCopies(fresh: Copy[]) {
    if (!owner) return;
    const made: entMeshComponent[] = [];
    for (const copy of fresh) {
      const { mesh, transform: t } = copy;
      const c = new g.entMeshComponent();
      c.name = 'cyberrp_holster_' + (++counter);
      (c as unknown as Native).mesh = BigInt(mesh.hash);
      c.meshAppearance = mesh.appearance;
      (c as unknown as Native).chunkMask = BigInt(mesh.mask);
      const binding = new g.entHardTransformBinding(); binding.bindName = copy.bindName; binding.slotName = copy.slotName;
      c.parentTransform = binding;
      transform(c, t);
      owner.AddComponent(c);
      made.push(c);
    }
    if (made.length) (owner as unknown as Native).ReassembleWithComponents([...made]);
    reacquire(fresh);
    reacquire();
    visibility();
    if (!made.length) { status(); return; }
    settling = true;
    const ticket = generation;
    settleTimer = setTimeout(() => safe('settle copies', () => {
      if (ticket !== generation) return;
      settling = false;
      if (!enabled || !active()) { clear(); return; }
      const current = g.GetPlayerObject();
      if (!current || json(current.GetEntityID()) !== ownerId) { clear(); return; }
      reacquire(fresh);
      reacquire();
      // The one proven post-reassembly transform pass; never move a settled copy.
      for (const copy of fresh) if (copy.live) safe('settle transform', () => transform(copy.live!, copy.transform));
      visibility();
      hideUnused();
      status();
    }), 300);
  }
  function tick() {
    if (!enabled) { emptyReport(); if (owner) clear(); return; }
    if (!active()) { emptyReport(); if (owner) clear(); owner = undefined; ownerId = ''; placements = []; return; }
    const player = g.GetPlayerObject();
    if (!player) { emptyReport(); if (owner) clear(); owner = undefined; ownerId = ''; return; }
    const id = json(player.GetEntityID());
    if (id !== ownerId) { clear(); prewarmed.clear(); owner = player; ownerId = id; }
    const transactions = g.ScriptGameInstance.GetTransactionSystem();
    const held = transactions.GetItemInSlot(player, 'AttachmentSlots.WeaponRight');
    if (held) {
      const record = recordName(held.GetItemID());
      const meshes: Mesh[] = [];
      for (const c of components(held)) {
        const mesh = safe('capture mesh', () => {
          if (!c.IsA('entMeshComponent') && !c.IsA('entSkinnedMeshComponent')) return;
          const hash = uint64(meshHash(c));
          if (hash === '0') return;
          let mask = ALL_BITS;
          try { mask = uint64(c.chunkMask); } catch { /* unreadable masks use every chunk */ }
          return { hash, appearance: String(c.meshAppearance), mask };
        });
        if (mesh) meshes.push(mesh);
      }
      if (meshes.length && json(meshes) !== json(cache.get(record))) {
        for (const mesh of meshes) knownHashes.add(mesh.hash);
        cache.set(record, meshes); persist(); reported.delete('no meshes yet for ' + record); say('cached ' + record);
      }
    }
    const equipment = g.ScriptGameInstance.GetScriptableSystemsContainer().Get('EquipmentSystem');
    const wheel: Weapon[] = [];
    const claimed = new Set<Mirror['weapons'][number]>();
    const raw: string[] = [];
    const previousFamilies = json(seenFamilies);
    for (let slot = 0; slot < 3; slot++) {
      const item = equipment.GetItemInEquipSlot(player, gamedataEquipmentArea.Weapon, slot);
      if (!g.gameItemID.IsValid(item)) { raw.push(slot + ': record=none type=none family=none kind=none cached=false'); continue; }
      const data = transactions.GetItemData(player, item);
      const type = data ? Number(data.GetItemType()) : undefined;
      const classification = type === undefined ? undefined : HOLSTER_ITEM_TYPES.get(type);
      const { family, kind } = classification ?? {};
      const record = recordName(item);
      raw.push(slot + ': record=' + record + ' type=' + (type ?? 'none') + ' family=' + (family ?? 'none') + ' kind=' + (kind ?? 'none') + ' cached=' + cache.has(record));
      if (family && kind) {
        seenFamilies[record] = family;
        // Each RP inventory entry backs at most one wheel weapon.
        const mirrored = mirrorWeapons.find(w => !claimed.has(w) && w.slot === String(slot + 1) && w.item === record)
          ?? mirrorWeapons.find(w => !claimed.has(w) && w.item === record);
        if (mirrored) claimed.add(mirrored);
        if (receivedMirror && !mirrored) { once('not in RP inventory: ' + record); continue; }
        wheel.push({ key: itemKey(item), record, family, kind, preferred: mirrored?.holster ?? undefined });
      }
    }
    if (json(seenFamilies) !== previousFamilies) familiesChanged?.({ ...seenFamilies });
    const read = raw.join('; ');
    if (read !== wheelRead) { wheelRead = read; say('raw wheel ' + read); }
    placements = placeHolsterWeapons(wheel);
    safe('report', () => {
      const cached = placements.filter(p => (meshesFor(p.record)?.length ?? 0) > 0);
      const drawn = g.ScriptedPuppet.GetActiveWeapon(player);
      const index = drawn ? cached.findIndex(p => p.key === itemKey(drawn.GetItemID())) : -1;
      report({ weapons: cached.map(p => ({ record: p.record, family: p.family, kind: p.kind, slot: p.slot,
        meshes: meshesFor(p.record)!.slice(0, 8).map(m => ({ ...m, appearance: m.appearance.slice(0, 64) })) })),
        drawn: index < 0 ? null : index });
    });
    for (const w of wheel) if (!placements.some(p => p.key === w.key)) once('no free spot for ' + w.record);
    for (const p of placements) if (!meshesFor(p.record)?.length) once('no meshes yet for ' + p.record);
    const next = json(placements.map(p => ({ ...p, meshes: meshesFor(p.record) ?? [] })));
    if (next !== signature) { build(next); say('placements ' + placements.map(p => p.record + '=' + p.slot + ' preferred=' + (p.preferred ?? 'default')).join(', ')); return; }
    if (settling) return;
    if (Date.now() - lastCheck >= 1000) {
      lastCheck = Date.now();
      if (!reacquire()) { once('live copies disappeared; rebuilding'); prewarmed.clear(); build(next); return; }
    }
    // Copies made in first person stay visible in ITP; unknown state means no prewarm.
    if (firstPerson()) prewarm(wheel);
    visibility();
  }
  const poll = () => safe('poll', tick);
  const timer = setInterval(poll, 350);
  mp.commands.add('rpholster', (_id, args) => safe('command', () => {
    switch (args[0]) {
      case 'frame': measureFrames(); break;
      case 'nudge': {
        const usage = () => say('usage: rpholster nudge <family-or-kind> <slot> <dx> <dy> <dz> [<rx> <ry> <rz>] | reset | show');
        if (args.length === 2 && args[1] === 'show') {
          for (const [key, t] of overrides) tuneLog(key, t);
          break;
        }
        if (args.length === 2 && args[1] === 'reset') {
          overrides.clear(); prewarmed.clear(); clear(); poll();
          break;
        }
        const target = args[1]!;
        const kind = HOLSTER_KINDS.find(kind => kind === target);
        const family = kind ? HOLSTER_KIND_FAMILIES[kind] : target as HolsterFamily;
        const slot = args[2] as HolsterSlot;
        if ((args.length !== 6 && args.length !== 9) ||
            !Object.prototype.hasOwnProperty.call(HOLSTER_CHOICES, family) || !HOLSTER_CHOICES[family].includes(slot)) {
          usage(); break;
        }
        const numbers = args.slice(3).map(value => value.trim() === '' ? NaN : Number(value));
        if (!numbers.every(Number.isFinite)) { usage(); break; }
        const key = target + '.' + slot;
        const current = overrides.get(key) ?? holsterTransform(family, kind, slot)!;
        const q = args.length === 9
          ? rotateLocal([current[3], current[4], current[5], current[6]], [numbers[3]!, numbers[4]!, numbers[5]!])
          : [current[3], current[4], current[5], current[6]] as const;
        const next: HolsterTransform = [current[0] + numbers[0]!, current[1] + numbers[1]!, current[2] + numbers[2]!, ...q];
        if (!next.every(Number.isFinite)) { usage(); break; }
        overrides.set(key, next);
        tuneLog(key, next);
        prewarmed.clear(); clear(); poll();
        break;
      }
      case 'inspect': {
        const fields = ['renderingPlane', 'forceAutoHideDistance', 'isEnabled', 'visualScale', 'meshAppearance',
          'renderingPlaneAnimationParam', 'objectTypeID', 'castShadows', 'castLocalShadows', 'LODMode', 'order', 'forcedLodDistance'];
        const read = (fn: () => unknown): string => {
          try { const value = fn(); return value === undefined ? '?' : String(value); } catch { return '?'; }
        };
        let lines = 0;
        const inspect = (tag: string, c: Native) => {
          if (lines >= 40) return;
          const className = safe('inspect class name', () => String(c.GetClassName()));
          say(tag + ' name=' + read(() => c.name) + ' class=' + (className ?? '?') +
            ' IsEnabled()=' + read(() => c.IsEnabled()) + ' ' + fields.map(field => field + '=' + read(() => c[field])).join(' '));
          lines++;
        };
        const assigned = new Set(copies.map(copy => copy.live));
        for (const copy of copies) if (copy.live) inspect('copy', copy.live as unknown as Native);
        if (owner && lines < 40) for (const c of components(owner)) {
          if (lines >= 40) break;
          if (!assigned.has(c as entMeshComponent) && safe('inspect mesh type', () =>
            c.IsA('entMeshComponent') || c.IsA('entSkinnedMeshComponent'))) inspect('body', c);
        }
        break;
      }
      case 'tpp':
        safe('tpp event', () => {
          if (!owner) { say('no player'); return; }
          const ev = new (g as unknown as Native).ActivateTPPRepresentationEvent();
          ev.playerController = owner;
          (owner as unknown as Native).QueueEvent(ev);
          say('tpp event queued');
        });
        break;
      case 'plane': {
        const input = args[1];
        if (input === undefined) { say('usage: rpholster plane <value>'); break; }
        const numeric = Number(input);
        const value = input.trim() !== '' && Number.isFinite(numeric) ? numeric
          : (g as unknown as Native).ERenderingPlane?.[input] ?? input;
        for (const copy of copies) if (copy.live) {
          safe('set rendering plane', () => {
            (copy.live as unknown as Native).renderingPlane = value;
            say('copy name=' + String(copy.live!.name) + ' renderingPlane=' + String(value));
          });
        }
        for (const copy of copies) if (copy.live && copy.visible) safe('retoggle plane', () => {
          copy.live!.Toggle(false);
          copy.live!.Toggle(true);
        });
        break;
      }
      case 'retoggle': {
        const ticket = generation;
        const targets = copies.filter(copy => copy.live).map(copy => ({ copy, live: copy.live! }));
        for (const { live } of targets) safe('retoggle off', () => live.Toggle(false));
        setTimeout(() => safe('retoggle copies', () => {
          if (ticket !== generation) return;
          let n = 0;
          for (const { copy, live } of targets) if (copy.live === live && copy.visible) safe('retoggle on', () => {
            live.Toggle(true);
            n++;
          });
          say('retoggled ' + n);
        }), 100);
        break;
      }
      case 'rebuild': clear(); poll(); break;
      case 'off': enabled = false; emptyReport(); clear(); say('off'); break;
      case 'on': enabled = true; say('on'); poll(); break;
      case 'forget': clear(); cache.clear(); reported.clear(); persist(); say('mesh cache cleared'); break;
      case undefined:
        say(json({ enabled, placements, cacheSize: cache.size, liveCopies: copies.filter(c => c.live).length, needed: copies.length, poolSize: liveCopies().length })); break;
      default: say('usage: rpholster [rebuild|off|on|forget|inspect|tpp|plane <value>|retoggle|frame|nudge <family-or-kind> <slot> <dx> <dy> <dz> [<rx> <ry> <rz>] | nudge reset | nudge show]');
    }
  }));
  mp.events.on('resourceStop', () => { unsubscribe(); clearInterval(timer); clear(); });
  say('installed');
  return { resend() { lastReport = ''; poll(); } };
}
