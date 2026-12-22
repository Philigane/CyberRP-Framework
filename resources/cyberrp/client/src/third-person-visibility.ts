import type { entIComponent } from '@cybermp/client-types/game';

// Rendering cannot be verified from IsEnabled. Enable these separately for an in-game
// experiment; F4 rolls back the snapshot if the body disappears visually.
export const ENABLE_TPP_REPRESENTATION_COMPONENT = false;
export const ENABLE_SPAWNED_CAMERA_REPRESENTATION_EVENT = true;
export const ENABLE_HEAD_COMPONENTS = true;
export const ENABLE_MANUAL_TPP_HEAD_SWAP = false;

type Component = entIComponent & { isEnabled?: boolean };
const read = (get: () => unknown): unknown => { try { return get(); } catch { return undefined; } };
const enabled = (c: Component): boolean | undefined => {
  const value = read(() => c.IsEnabled());
  const fallback = typeof value === 'boolean' ? value : read(() => c.isEnabled);
  return typeof fallback === 'boolean' ? fallback : undefined;
};
const name = (c: Component) => String(read(() => c.GetName()));
const klass = (c: Component) => String(read(() => c.GetClassName()));
const head = (c: Component) => /^(he_|heb_|ht_).*basehead|^face_rig$/.test(name(c));
const representation = (c: Component) => name(c) === 'TPPRepresentation';
const fields = ['isEnabled', 'chunkMask', 'renderingPlane', 'renderingPlaneAnimationParam',
  'visibilityAnimationParam', 'useProxyMeshAsShadowMesh'];

export function captureHeadVisibility(components: Component[], log: (message: string, error?: unknown) => void) {
  const snapshots = new Map<string, { component: Component; enabled: boolean | undefined; changed: boolean }>();
  const counts = (list: Component[]) => {
    const result = new Map<string, number>();
    for (const c of list) { const key = name(c) + ' class=' + klass(c); result.set(key, (result.get(key) ?? 0) + 1); }
    return result;
  };
  const before = counts(components);
  const keyed = (list: Component[]) => {
    const seen = new Map<string, number>();
    return list.map((c) => {
      const base = name(c) + ':' + klass(c);
      const index = seen.get(base) ?? 0;
      seen.set(base, index + 1);
      const id = read(() => c.id);
      return { c, key: typeof id === 'string' && id ? 'id:' + id : base + ':' + index };
    });
  };
  const diagnose = (stage: string, list: Component[]) => {
    for (const { c, key } of keyed(list)) {
      if (!head(c) && !representation(c) && name(c) !== 'head_shadowmesh') continue;
      if (!snapshots.has(key)) snapshots.set(key, { component: c, enabled: enabled(c), changed: false });
      const values = fields.map((key) => key + '=' + String(read(() => (c as unknown as Record<string, unknown>)[key])));
      log('CyberRP: TPP head component stage=' + stage + ' name=' + name(c) + ' class=' + klass(c)
        + ' enabled=' + enabled(c) + ' ' + values.join(' '));
    }
  };
  const toggle = (c: Component, value: boolean) => {
    try { c.Toggle(value); }
    catch (error) {
      if (typeof read(() => c.isEnabled) !== 'boolean') throw error;
      c.isEnabled = value;
    }
  };
  diagnose('before-attach', components);
  let restored = false;
  return {
    afterAttach(list: Component[]) {
      diagnose('after-attach', list);
      let added = 0;
      // Compare multiplicities, not JS proxy identity: duplicate mesh names are real.
      for (const [key, count] of counts(list)) {
        const delta = Math.max(0, count - (before.get(key) ?? 0));
        if (delta) { added += delta; log('CyberRP: TPP head component added ' + key + ' count=' + delta); }
      }
      log('CyberRP: TPP head component additions=' + added);
      for (const { c, key } of keyed(list)) {
        if (!(ENABLE_HEAD_COMPONENTS && head(c)) && !(ENABLE_TPP_REPRESENTATION_COMPONENT && representation(c))) continue;
        const snapshot = snapshots.get(key)!;
        if (snapshot.enabled === undefined) {
          log('CyberRP: TPP head toggle skipped unknown original state name=' + name(c));
          continue;
        }
        // Even an already-enabled mesh may need Toggle(true) to refresh its native state.
        snapshot.component = c;
        snapshot.changed = true;
        try {
          toggle(c, true);
          log('CyberRP: TPP head toggle name=' + name(c) + ' original=' + snapshot.enabled + ' enabled=' + enabled(c));
        } catch (error) { log('CyberRP: TPP head toggle failed name=' + name(c), error); }
      }
    },
    restore() {
      if (restored) return true;
      restored = true;
      let ok = true;
      for (const snapshot of snapshots.values()) {
        const c = snapshot.component;
        if (!snapshot.changed || snapshot.enabled === undefined) continue;
        try {
          toggle(c, snapshot.enabled);
          const confirmed = enabled(c) === snapshot.enabled;
          ok = confirmed && ok;
          log('CyberRP: TPP head component restored name=' + name(c) + ' enabled=' + snapshot.enabled + ' confirmed=' + confirmed);
        } catch (error) { ok = false; log('CyberRP: TPP head component restore failed name=' + name(c), error); }
      }
      return ok;
    },
  };
}

export function logBodyVisibility(components: Component[], stage: string, log: (message: string) => void) {
  for (const target of ['t0_000_pma_base__full', 'torso', 'legs']) {
    const matches = components.filter((c) => name(c) === target);
    if (!matches.length) log('CyberRP: TPP body component stage=' + stage + ' name=' + target + ' found=false');
    for (const c of matches) log('CyberRP: TPP body component stage=' + stage + ' name=' + target + ' enabled=' + enabled(c));
  }
}
