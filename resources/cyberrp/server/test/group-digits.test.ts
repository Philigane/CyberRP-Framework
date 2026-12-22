import { describe, expect, it } from 'vitest';
import { groupDigits } from '../../shared/locale';
import { formatAmount } from '../src/money/views';

describe('groupDigits', () => {
  it('keeps the fr and en texts of before', () => {
    expect(formatAmount(1250, 'fr')).toBe('1 250');
    expect(formatAmount(-1234567, 'fr')).toBe('-1 234 567');
    expect(formatAmount(1250, 'en')).toBe('1,250');
    expect(formatAmount(999, 'en')).toBe('999');
  });

  it('uses Intl for other languages', () => {
    expect(groupDigits(1250, 'de')).toBe(new Intl.NumberFormat('de').format(1250));
  });
});
