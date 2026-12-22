import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { HelpPrompt, HelpPrompts } from '../src/components/help-prompts';
import { ui } from '../src/store/ui';

describe('help prompts', () => {
  afterEach(() => {
    ui.helps = [];
  });
  it('draws a key and its text like « C Quitter »', () => {
    const html = renderToStaticMarkup(
      <HelpPrompt keyLabel="G" text="Saluer" />,
    );
    expect(html).toContain('>G<');
    expect(html).toContain('Saluer');
  });
  it('stacks the prompts the client pushed, nothing when there are none', () => {
    expect(renderToStaticMarkup(<HelpPrompts />)).toBe('');
    ui.helps = [
      { id: 'probe/a', keyLabel: 'G', text: 'Saluer' },
      { id: 'cyberrp/cyberrp:closeView', keyLabel: 'C', text: 'Quitter' },
    ];
    const html = renderToStaticMarkup(<HelpPrompts />);
    expect(html.match(/class="help-prompt /g)).toHaveLength(2);
    expect(html.indexOf('Saluer')).toBeLessThan(html.indexOf('Quitter'));
  });
});
