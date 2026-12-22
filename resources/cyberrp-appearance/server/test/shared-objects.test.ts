import { describe, expect, it } from 'vitest';
import { appearanceMigrations, createAppearanceExtension } from '../src/appearance-extension';
import { createAppearanceStep } from '../src/appearance-step';
import { createOutfitStep } from '../src/outfit-step';
import { CreationSessions } from '../src/sessions';
import { config, makeView } from './fixtures';

/**
 * The CyberMP runtime walks every value handed to another resource and takes
 * an object reached twice (shared, not only cyclic) for a circular reference.
 * Returns the path of the first object reached twice, if any.
 */
export function findSharedObject(root: unknown): string | null {
  const seen = new Map<object, string>();
  const walk = (value: unknown, path: string): string | null => {
    if (value === null || typeof value !== 'object') return null;
    const before = seen.get(value);
    if (before !== undefined) return `${path} (also at ${before})`;
    seen.set(value, path);
    for (const key of Object.keys(value)) {
      const found = walk((value as Record<string, unknown>)[key], `${path}.${key}`);
      if (found) return found;
    }
    return null;
  };
  return walk(root, '$');
}

describe('values sent to the core', () => {
  const deps = () => ({
    config,
    view: makeView(),
    sessions: new CreationSessions(),
    log: () => {},
  });

  it('the finder sees a shared object', () => {
    const shared = {};
    expect(findSharedObject({ a: shared, b: shared })).not.toBeNull();
    expect(findSharedObject({ a: {}, b: {} })).toBeNull();
  });

  it('the appearance step def shares no object', () => {
    expect(findSharedObject(createAppearanceStep(deps()))).toBeNull();
  });

  it('the outfit step def shares no object', () => {
    expect(findSharedObject(createOutfitStep({ ...deps(), inventory: { seed: async () => ({ ok: true }) } }))).toBeNull();
  });

  it('the extension def shares no object', () => {
    expect(findSharedObject(createAppearanceExtension())).toBeNull();
    expect(findSharedObject(appearanceMigrations)).toBeNull();
  });
});
