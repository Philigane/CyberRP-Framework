import { describe, expect, it } from 'vitest';
import { takeKind, type GroundTake } from '../src/inventory/ground-take';

const note = (item: string, until: number, pileId = 7): GroundTake => ({ item, pileId, until });

describe('takeKind', () => {
  it('a take from a known bag reports groundTake, not pickup', () => {
    expect(takeKind('Items.Jacket', 1000, [note('Items.Jacket', 3000)])).toEqual({ kind: 'groundTake', pileId: 7 });
  });
  it('a pickup with no bag note stays pickup', () => {
    expect(takeKind('Items.Jacket', 1000, [note('Items.Other', 3000)])).toEqual({ kind: 'pickup' });
    expect(takeKind('Items.Jacket', 1000, [])).toEqual({ kind: 'pickup' });
  });
  it('an expired note is ignored', () => {
    const notes = [note('Items.Jacket', 1000)];
    expect(takeKind('Items.Jacket', 1000, notes)).toEqual({ kind: 'pickup' });
    expect(notes).toHaveLength(0);
  });
  it('a note is used once', () => {
    const notes = [note('Items.Jacket', 3000)];
    expect(takeKind('Items.Jacket', 1000, notes).kind).toBe('groundTake');
    expect(takeKind('Items.Jacket', 1001, notes).kind).toBe('pickup');
  });
});
