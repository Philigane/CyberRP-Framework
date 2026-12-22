/**
 * The hair mesh of the playable character.
 *
 * The mesh path of a component goes through the resource layer of the game
 * and is read with `ToString(component.mesh)`, on the hair component only.
 * `component.appearancePath` must never be read: it crashes the game.
 *
 * Proven sequence to put a mesh back:
 * `ChangeResource(ref, true)`, 500 ms, then `ChangeAppearance(variant, true)`.
 */
import type { entEntity, entIComponent } from '@cybermp/client-types/game';
import type { CharacterProfile } from '@freeroam/shared/character-profile';
import { mp } from '../../mp';

/** Delay between `ChangeResource` and `ChangeAppearance`, proven in game. */
const RESOURCE_SETTLE_MS = 500;

export type HairMesh = { meshPath: string; variant: string };

/** The main hair component: `hh_` prefix, and not its shadow. */
export function isMainHairName(name: string): boolean {
  return name.startsWith('hh_') && !name.includes('shadow');
}

function tryRead<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** The first main hair component of the entity, if any. */
export function findHairComponent(
  entity: entEntity,
): entIComponent | undefined {
  const components = tryRead(() => entity.GetComponents()) ?? [];
  for (const component of components) {
    if (!component) continue;
    const name = tryRead(() => component.name);
    if (typeof name === 'string' && isMainHairName(name)) return component;
  }
  return undefined;
}

/**
 * The mesh path and variant held by a hair component. `undefined` when the
 * path is empty or the read throws.
 */
export function readHairMesh(component: entIComponent): HairMesh | undefined {
  try {
    const mesh = (component as unknown as { mesh?: unknown }).mesh;
    if (!mesh) return undefined;
    const meshPath = mp.game.redResourceReferenceScriptToken.ToString(
      mesh as never,
    );
    if (typeof meshPath !== 'string' || !meshPath) return undefined;
    const variant = (component as unknown as { meshAppearance?: string })
      .meshAppearance;
    return { meshPath, variant: typeof variant === 'string' ? variant : '' };
  } catch {
    return undefined;
  }
}

/**
 * Puts the target mesh and variant on a hair component.
 *
 * - `unchanged`: the component already holds the target.
 * - `applied`: the mesh path read back equals the target.
 * - `failed`: a call threw, or the mesh path read back differs.
 */
export async function applyHairMesh(
  component: entIComponent,
  target: HairMesh,
): Promise<'unchanged' | 'applied' | 'failed'> {
  const current = readHairMesh(component);
  // An empty saved variant means the capture could not read it: only the mesh
  // path is compared then, or every look would re-apply the same mesh.
  if (
    current &&
    current.meshPath === target.meshPath &&
    (!target.variant || current.variant === target.variant)
  ) {
    return 'unchanged';
  }

  try {
    const ref = mp.game.redResourceReferenceScriptToken.FromString(
      target.meshPath,
    );
    component.ChangeResource(ref as never, true);
    await new Promise<void>((resolve) =>
      setTimeout(resolve, RESOURCE_SETTLE_MS),
    );
    if (target.variant) component.ChangeAppearance(target.variant, true);
  } catch {
    return 'failed';
  }

  return readHairMesh(component)?.meshPath === target.meshPath
    ? 'applied'
    : 'failed';
}

/** The hair mesh saved in a profile, if the capture got one. */
export function savedHairMesh(
  profile: CharacterProfile | null,
): HairMesh | undefined {
  const components = profile?.appearance?.components ?? [];
  for (const component of components) {
    if (!isMainHairName(component.componentName) || !component.meshPath) {
      continue;
    }
    return {
      meshPath: component.meshPath,
      variant: component.appearanceName,
    };
  }
  return undefined;
}
