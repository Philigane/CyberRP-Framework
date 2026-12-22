import type { entIComponent } from '@cybermp/client-types/game';
import { mp } from './mp';

/**
 * Reading the component at this index of V throws on the bridge, so it is
 * skipped. The other visual components stay readable.
 */
const UNREADABLE_INDEXES = new Set([8]);

function safe<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

function componentName(component: entIComponent, index: number): string {
  const field = safe(() => component.name);
  if (typeof field === 'string' && field) return field;
  const name = safe(() => component.GetName());
  if (typeof name === 'string' && name) return name;
  return `component_${index}`;
}

function appearanceOf(component: entIComponent): string {
  const field = safe(
    () => (component as unknown as { meshAppearance?: string }).meshAppearance,
  );
  if (typeof field === 'string' && field) return field;
  const name = safe(() => component.GetAppearanceName());
  return typeof name === 'string' ? name : '';
}

/**
 * What V wears right now: one `name=appearance on|off` entry per mesh
 * component, sorted. `undefined` without a player.
 */
export function readLook(): string[] | undefined {
  const player = safe(() => mp.game.GetPlayer());
  if (!player) return undefined;
  const components = safe(() => player.GetComponents()) ?? [];
  const look: string[] = [];
  components.forEach((component, index) => {
    if (!component || UNREADABLE_INDEXES.has(index)) return;
    const className = safe(() => component.GetClassName());
    if (typeof className !== 'string' || !className.includes('MeshComponent'))
      return;
    const enabled = safe(() => component.IsEnabled()) !== false;
    look.push(
      `${componentName(component, index)}=${appearanceOf(component)} ${enabled ? 'on' : 'off'}`,
    );
  });
  return look.sort();
}

/** Entries of `a` missing from `b`, then entries of `b` missing from `a`. */
export function lookDifferences(a: string[], b: string[]): number {
  const left = new Set(a);
  const right = new Set(b);
  let count = 0;
  for (const entry of left) if (!right.has(entry)) count++;
  for (const entry of right) if (!left.has(entry)) count++;
  return count;
}
