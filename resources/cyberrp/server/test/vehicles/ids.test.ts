import { describe, expect, it, vi } from 'vitest';
import { newPlate, newSerial } from '../../src/vehicles/ids';

describe('vehicle identifiers', () => {
  it.each([
    [newPlate, /^NC-\d{4}-[A-Z]{2}$/, 'NC-0000-AA'],
    [newSerial, /^CH-[0-9A-F]{4}-[0-9A-F]{4}$/, 'CH-0000-0000'],
  ] as const)('generates formatted identifiers and retries collisions', (generate, pattern, first) => {
    expect(generate(() => false, () => 0)).toBe(first);
    let value = 0;
    const taken = vi.fn(() => { value = 0.99999; return taken.mock.calls.length === 1; });
    const next = generate(taken, () => value);
    expect(next).toMatch(pattern);
    expect(next).not.toBe(first);
    expect(taken).toHaveBeenCalledTimes(2);
    const used = new Set<string>();
    for (let i = 0; i < 100; i++) used.add(generate(id => used.has(id)));
    expect(used.size).toBe(100);
    for (const id of used) expect(id).toMatch(pattern);
  });
});
