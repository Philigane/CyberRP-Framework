import { describe, expect, it } from 'vitest';
import { previewPrivacy } from '../src/game/preview-privacy';
import { createVisualCatalog, visualParts } from '../src/game/puppet-catalog';
import bodies from '../src/game/puppet-bodies.json';

const male = createVisualCatalog('male');
const hidden = [...male.family('genitals')];
const resourceId = (path: string) => String(hidden.indexOf(path) + 1);

describe('local clinic puppet coverage', () => {
  it('hides the six male shapes and hair layers from recipes, live references and native reassembly', () => {
    const mask = previewPrivacy('male', new Map(), resourceId);
    expect(hidden).toHaveLength(6);
    for (const path of hidden) {
      expect(mask.excludes(path)).toBe(true);
      expect(mask.excludes(path.replaceAll('\\', '/').toUpperCase())).toBe(true);
      expect(mask.excludes('?', resourceId(path))).toBe(true);
    }
    expect(mask.excludes('?', null, 'penis_dangles')).toBe(true);
    expect(mask.excludes('?', '0', 'root')).toBe(false);
    expect([...male.family('genitals')]).toEqual(hidden);
  });

  it('does not drop the body, arm, eye, chest or underwear parts', () => {
    const mask = previewPrivacy('male', new Map(), resourceId);
    const visible = [
      ...bodies.male.components.map(p => p.resource),
      ...male.family('underpants'), ...male.family('body_color_censored'),
      ...visualParts.map(p => p[1]!).filter(path => /__nipple\.mesh$/i.test(path)),
    ];
    expect(visible.some(path => path.includes('__nipple.'))).toBe(true);
    expect(visible.filter(path => mask.excludes(path))).toEqual([]);
  });

  it('retains the five choices of underwear for every male body setting', () => {
    for (let genital = 0; genital < male.count('genitals'); genital++) {
      for (let color = 0; color < male.count('underpants'); color++) {
        const original = new Map([['genitals', genital], ['underpants', color]]);
        const mask = previewPrivacy('male', original, resourceId);
        const parts = [...mask.view].flatMap(([name, index]) =>
          male.resolve(name, index, mask.view) ?? []);
        const visible = parts.map(id => visualParts[id]!).filter(p => !mask.excludes(p[1]!, null, p[4]));
        expect(visible).toHaveLength(1);
        expect(visible[0]![2]).toBe(['default', 'black', 'blue', 'grey', 'pink'][color]);
        expect([...original]).toEqual([['genitals', genital], ['underpants', color]]);
      }
    }
  });

  it('covers an incomplete draft or fitting without changing the saved selection', () => {
    for (const choices of [new Map<string, number>(), new Map([['underpants', 999]])]) {
      const before = [...choices];
      const mask = previewPrivacy('male', choices, resourceId);
      expect(mask.view.get('underpants')).toBe(0);
      expect([...choices]).toEqual(before);
    }
  });

  it('does not change the female preview', () => {
    const mask = previewPrivacy('female', new Map(), resourceId);
    expect(mask.view.size).toBe(0);
    expect(mask.excludes(hidden[0]!, '1', 'penis_dangles')).toBe(false);
  });
});
