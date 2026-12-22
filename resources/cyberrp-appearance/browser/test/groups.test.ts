import { describe, expect, it } from 'vitest';
import { groupedOptions, type EditorOption } from '../src/lib/groups';

const opt = (group: string, name: string): EditorOption => ({
  category: 'head',
  slot: 0,
  name,
  group,
  label: { fr: name, en: name },
  blockedValues: [],
  index: 0,
  count: 3,
});

describe('groupedOptions', () => {
  it('orders the groups like AppearanceGroup, whatever the order received', () => {
    const groups = groupedOptions([opt('hair', 'h'), opt('face', 'f'), opt('body', 'b'), opt('eyes', 'e')]);
    expect(groups.map((g) => g.group)).toEqual(['face', 'eyes', 'hair', 'body']);
  });

  it('drops the groups without option', () => {
    expect(groupedOptions([]).length).toBe(0);
    expect(groupedOptions([opt('skin', 's')]).map((g) => g.group)).toEqual(['skin']);
  });

  it('keeps the order of the options inside a group', () => {
    const groups = groupedOptions([opt('hair', 'c'), opt('face', 'x'), opt('hair', 'a'), opt('hair', 'b')]);
    expect(groups.find((g) => g.group === 'hair')?.options.map((o) => o.name)).toEqual(['c', 'a', 'b']);
  });

  it('keeps an unknown group after the known ones instead of losing its options', () => {
    const groups = groupedOptions([opt('mystery', 'm'), opt('face', 'f')]);
    expect(groups.map((g) => g.group)).toEqual(['face', 'mystery']);
  });
});
