import { expect, it } from 'vitest';
import { drawNumber, isNumber } from '../../src/money/numbers';

it('draws a well formed number and redraws when taken', () => {
  expect(drawNumber(() => false)).toMatch(/^MB-\d{4}-\d{4}$/);
  const values = [0, 0, 0.5, 0.5];
  let i = 0;
  const random = () => values[i++ % values.length]!;
  const taken = takenOf(['MB-0000-0000']);
  const n = drawNumber(taken, random);
  expect(n).not.toBe('MB-0000-0000');
  expect(isNumber(n)).toBe(true);
});

it('validates number shape', () => {
  expect(isNumber('MB-1234-5678')).toBe(true);
  expect(isNumber('MB-123-5678')).toBe(false);
  expect(isNumber('xx-1234-5678')).toBe(false);
});

function takenOf(list: string[]) {
  return (n: string) => list.includes(n);
}
