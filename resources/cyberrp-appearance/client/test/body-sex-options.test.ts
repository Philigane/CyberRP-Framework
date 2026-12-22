import { describe, expect, it } from 'vitest';
import {
  optionsForSex,
  planOptionReset,
  type SexScopedOption,
} from '../src/game/body-sex-options';

const table: SexScopedOption[] = [
  { category: 'head', slot: 1, name: 'skin_color' },
  { category: 'body', slot: 20, name: 'genitals', sex: 'male' },
  { category: 'body', slot: 51, name: 'underpants' },
];

const saved = [
  { category: 'head', slot: 1, name: 'skin_color', index: 10 },
  { category: 'body', slot: 20, name: 'genitals', index: 2 },
  { category: 'body', slot: 51, name: 'underpants', index: 0 },
];

describe('planOptionReset', () => {
  it('keeps the shared options when the sex changes', () => {
    const plan = planOptionReset(saved, table, [], 'female');
    expect(plan.kept.map((o) => o.name)).toEqual(['skin_color', 'underpants']);
  });

  it('drops the option of the other sex when it has no default', () => {
    const plan = planOptionReset(saved, table, [], 'female');
    expect(plan.reset).toEqual([{ option: saved[1]!, to: null }]);
  });

  it('resets the option of the other sex to the default of the new sex', () => {
    const plan = planOptionReset(saved, table, [{ category: 'body', slot: 20, index: 5 }], 'female');
    expect(plan.reset).toEqual([{ option: saved[1]!, to: 5 }]);
  });

  it('keeps an option of the new sex', () => {
    const plan = planOptionReset(saved, table, [], 'male');
    expect(plan.kept).toHaveLength(3);
    expect(plan.reset).toHaveLength(0);
  });

  it('drops an option the table does not know', () => {
    const plan = planOptionReset(
      [...saved, { category: 'head', slot: 999, name: 'gone', index: 1 }],
      table,
      [],
      'female',
    );
    expect(plan.reset).toContainEqual({ option: { category: 'head', slot: 999, name: 'gone', index: 1 }, to: null });
  });

  it('lists the options of a sex', () => {
    expect(optionsForSex(table, 'female').map((o) => o.name)).toEqual(['skin_color', 'underpants']);
    expect(optionsForSex(table, 'male').map((o) => o.name)).toEqual([
      'skin_color',
      'genitals',
      'underpants',
    ]);
  });
});
