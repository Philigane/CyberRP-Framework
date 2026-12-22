import { createFileRoute } from '@tanstack/react-router';
import { useSnapshot } from 'valtio';
import { ErrorLine } from '../components/ui';
import { useT } from '../hooks/use-t';
import { CreationShell } from '../components/creation-shell';
import { parseCreationView } from '../lib/views';
import { ui } from '../store/ui';

/**
 * A step provided by another resource draws its own interface in its own
 * page: this page only keeps the header and the tabs on screen.
 */
function ThirdPartyStep() {
  const snap = useSnapshot(ui);
  const { stepId, tabs } = parseCreationView(snap.view as Record<string, unknown>);
  const title = tabs.find((tab) => tab.id === stepId)?.title ?? '';
  const t = useT();
  return (
    <CreationShell title={title}>
      {snap.creationError && <ErrorLine>{t(snap.creationError.key)}</ErrorLine>}
    </CreationShell>
  );
}

export const Route = createFileRoute('/creation/step')({ component: ThirdPartyStep });
