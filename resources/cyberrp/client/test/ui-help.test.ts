import { describe, expect, it, vi } from 'vitest';
import { keyLabel } from '../../shared/ui-keys';
import { createHelp } from '../src/ui/help';

function setup() {
  const keys: Record<string, string | null> = {
    'probe:hello': 'IK_G',
    'probe:none': null,
  };
  const push = vi.fn();
  let locale: 'fr' | 'en' = 'fr';
  const help = createHelp({
    keyOf: (id) => keys[id] ?? null,
    keyLabel,
    locale: () => locale,
    push,
  });
  const last = () =>
    push.mock.calls.at(-1)?.[0] as {
      id: string;
      keyLabel: string;
      text: string;
    }[];
  return {
    keys,
    push,
    help,
    last,
    setLocale: (l: 'fr' | 'en') => {
      locale = l;
    },
  };
}

describe('contextual help prompts', () => {
  it('shows a raw key with its label and the text in the player language', () => {
    const { help, last, setLocale } = setup();
    setLocale('en');
    help.show('cyberrp', 'cyberrp:closeView', {
      key: 'IK_C',
      text: { fr: 'Quitter', en: 'Leave' },
    });
    expect(last()).toEqual([
      { id: 'cyberrp/cyberrp:closeView', keyLabel: 'C', text: 'Leave' },
    ]);
  });
  it('follows the key of an action after it changes', () => {
    const { help, keys, last } = setup();
    help.show('probe', 'hint', { action: 'probe:hello', text: 'Saluer' });
    expect(last()[0].keyLabel).toBe('G');
    keys['probe:hello'] = 'IK_F9';
    help.refresh();
    expect(last()[0].keyLabel).toBe('F9');
  });
  it('hides the help of an action without a key', () => {
    const { help, last } = setup();
    help.show('probe', 'hint', { action: 'probe:none', text: 'Rien' });
    expect(last()).toEqual([]);
  });
  it('keeps the three most recent', () => {
    const { help, last } = setup();
    for (const id of ['a', 'b', 'c', 'd'])
      help.show('probe', id, { key: 'IK_G', text: id });
    expect(last().map((h) => h.text)).toEqual(['b', 'c', 'd']);
    help.hide('probe', 'd');
    expect(last().map((h) => h.text)).toEqual(['a', 'b', 'c']);
  });
  it('showing an id again replaces it', () => {
    const { help, last } = setup();
    help.show('probe', 'a', { key: 'IK_G', text: 'one' });
    help.show('probe', 'a', { key: 'IK_H', text: 'two' });
    expect(last()).toEqual([{ id: 'probe/a', keyLabel: 'H', text: 'two' }]);
  });
  it('a stopped resource takes its helps away, others stay', () => {
    const { help, last } = setup();
    help.show('probe', 'a', { key: 'IK_G', text: 'mine' });
    help.show('other', 'a', { key: 'IK_G', text: 'theirs' });
    help.releaseOwner('probe');
    expect(last().map((h) => h.text)).toEqual(['theirs']);
  });
  it('clears everything when the character is dropped', () => {
    const { help, last } = setup();
    help.show('probe', 'a', { key: 'IK_G', text: 'x' });
    help.clear();
    expect(last()).toEqual([]);
  });
  it('another owner cannot hide a help it did not show', () => {
    const { help, last } = setup();
    help.show('probe', 'a', { key: 'IK_G', text: 'x' });
    help.hide('other', 'a');
    expect(last()).toHaveLength(1);
  });
});
