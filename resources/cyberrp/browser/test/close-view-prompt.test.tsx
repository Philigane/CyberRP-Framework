import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { CloseViewPrompt } from '../src/components/close-view-prompt';
import { ui } from '../src/store/ui';

describe('close view prompt', () => {
  afterEach(() => { ui.closeView = false; });
  it('shows « C Quitter » only while the close view is on', () => {
    expect(renderToStaticMarkup(<CloseViewPrompt />)).toBe('');
    ui.closeView = true;
    const html = renderToStaticMarkup(<CloseViewPrompt />);
    expect(html).toContain('>C<');
    expect(html).toContain('Quitter');
  });
});
