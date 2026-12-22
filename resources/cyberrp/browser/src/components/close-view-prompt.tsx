import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';
import { HelpPrompt } from './help-prompts';

/**
 * « C Quitter » while the close view of a terminal computer is on: the game
 * hides its hint behind our screen. Lot 9: the client now shows it through the
 * help prompts; this older switch draws the same prompt.
 */
export function CloseViewPrompt() {
  const { closeView } = useSnapshot(ui);
  const t = useT();
  if (!closeView) return null;
  return (
    <div
      role="status"
      className="close-view-prompt pointer-events-none fixed bottom-[14%] left-1/2 z-20 -translate-x-1/2"
    >
      <HelpPrompt keyLabel="C" text={t('closeView.leave')} />
    </div>
  );
}
