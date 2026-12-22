import { mp } from './mp';

export type Kind = 'morph' | 'garment' | 'skinned' | 'other';
export type AnyComponent = Record<string, any>;

export function attempt<T>(read: () => T): { ok: true; value: T } | { ok: false; error: string } {
  try {
    return { ok: true, value: read() };
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}

/** The kind of a component, tested in the order morph, garment, skinned. */
export function kindOf(component: AnyComponent): Kind {
  const isA = (name: string) => attempt(() => component.IsA(name) === true);
  for (const [cls, kind] of [
    ['entMorphTargetSkinnedMeshComponent', 'morph'],
    ['entGarmentSkinnedMeshComponent', 'garment'],
    ['entSkinnedMeshComponent', 'skinned'],
  ] as const) {
    const result = isA(cls);
    if (result.ok && result.value) return kind;
  }
  return 'other';
}

/** The hash of a resource reference, as a string; "0" means empty, null a failed read. */
export function hashOf(ref: unknown): string | null {
  try {
    return String(mp.game.redResourceReferenceScriptToken.GetHash(ref as never));
  } catch {
    return null;
  }
}

export function pathOf(ref: unknown): string {
  const result = attempt(() => mp.game.redResourceReferenceScriptToken.ToString(ref as never));
  return result.ok ? String(result.value) : `? (${result.error})`;
}

export function entityOf(handle: number): AnyComponent | null {
  const result = attempt(() =>
    mp.game.ScriptGameInstance.FindEntityByID(mp.game.entEntityID.FromHash(handle as never)),
  );
  return result.ok ? ((result.value as AnyComponent | null) ?? null) : null;
}

export function componentsOf(entity: AnyComponent): AnyComponent[] {
  const result = attempt(() => entity.GetComponents() as AnyComponent[]);
  return result.ok ? (result.value ?? []).filter(Boolean) : [];
}

export function nameOf(component: AnyComponent): string {
  const result = attempt(() => String(component.name));
  return result.ok ? result.value : '?';
}

/** A NEW component holding the data of `source`: a component is never shared. */
export function copyOf(source: AnyComponent, kind: Kind): AnyComponent | null {
  const ctor =
    kind === 'morph'
      ? mp.game.entMorphTargetSkinnedMeshComponent
      : kind === 'garment'
        ? mp.game.entGarmentSkinnedMeshComponent
        : mp.game.entSkinnedMeshComponent;
  const copy = new (ctor as any)() as AnyComponent;
  copy.name = nameOf(source);
  copy.meshAppearance = String(source.meshAppearance);
  copy.chunkMask = BigInt(String(source.chunkMask));
  copy.skinning = Object.assign(new (mp.game as any).entSkinningBinding(), { bindName: source.skinning?.bindName || 'root' });
  if (source.visualScale) copy.visualScale = source.visualScale;
  const hash = hashOf(kind === 'morph' ? source.morphResource : source.mesh);
  if (!hash || hash === '0') return null;
  if (kind === 'morph') copy.morphResource = BigInt(hash);
  else copy.mesh = BigInt(hash);
  return copy;
}

export function morphTargetsOf(entity: AnyComponent): { region: string; target: string; weight: number }[] {
  for (const method of ['GetMorphTargets', 'GetMorphWeights']) {
    const result = attempt(() => entity[method]() as AnyComponent[]);
    if (result.ok && Array.isArray(result.value)) {
      return result.value.map((entry) => ({
        region: String(entry.regionName),
        target: String(entry.targetName),
        weight: Number(entry.weight),
      }));
    }
  }
  return [];
}

