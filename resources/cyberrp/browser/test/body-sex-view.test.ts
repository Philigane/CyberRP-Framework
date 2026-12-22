import { describe, expect, it } from 'vitest';
import { isBodySexUpdate } from '../src/lib/views';
import { ui, uiActions } from '../src/store/ui';

const identity = (payload: Record<string, unknown>) => ({ stepId: 'identity', payload });

describe('late body sex report', () => {
  it('is recognised when only the body sex of the identity view changes', () => {
    expect(isBodySexUpdate(identity({}), identity({ bodySex: 'male' }))).toBe(true);
    expect(isBodySexUpdate(identity({ bodySex: 'male' }), identity({ bodySex: 'male' }))).toBe(false);
    expect(isBodySexUpdate({ stepId: 'description', payload: {} }, identity({ bodySex: 'male' }))).toBe(false);
  });

  it('does not restart the form: the view version stays', () => {
    uiActions.setView(identity({ draft: { firstname: 'Jo' } }));
    const version = ui.viewVersion;
    uiActions.setView(identity({ draft: { firstname: 'Jo' }, bodySex: 'female' }));
    expect(ui.viewVersion).toBe(version);
    expect((ui.view.payload as { bodySex?: string }).bodySex).toBe('female');
    // any other view still restarts the form
    uiActions.setView({ stepId: 'description', payload: {} });
    expect(ui.viewVersion).toBe(version + 1);
  });
});
