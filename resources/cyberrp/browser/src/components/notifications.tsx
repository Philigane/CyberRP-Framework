import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { type ShownNotification, ui, uiActions } from '../store/ui';

const BORDER: Record<ShownNotification['tone'], string> = {
  info: 'border-l-neon',
  success: 'border-l-[#3ddc84]',
  warning: 'border-l-yellow',
  error: 'border-l-hot',
};
const TITLE: Record<ShownNotification['tone'], string> = {
  info: 'text-neon',
  success: 'text-[#3ddc84]',
  warning: 'text-yellow',
  error: 'text-hot',
};

/** Lot 9: the stacked notifications, top right, the newest first; hidden while loading. */
export function Notifications() {
  const { notifications, loadingScreen, pendingLoading } = useSnapshot(ui);
  const t = useT();
  if (loadingScreen || pendingLoading || notifications.length === 0)
    return null;
  return (
    <ol
      aria-live="polite"
      className="fixed top-24 right-8 z-50 flex w-80 flex-col gap-2"
    >
      {notifications.map((n) => (
        <li
          key={n.id}
          role="status"
          data-tone={n.tone}
          className={`notification border border-line border-l-4 ${BORDER[n.tone]} bg-panel/95 px-4 py-2.5 text-sm normal-case tracking-normal shadow-lg`}
          onClick={() => uiActions.dismissNotification(n.id)}
        >
          {n.title && (
            <p
              className={`mb-0.5 text-xs font-semibold tracking-[0.15em] ${TITLE[n.tone]}`}
            >
              {n.title}
            </p>
          )}
          <p className="break-words text-fg">{n.i18n ? t(n.text) : n.text}</p>
        </li>
      ))}
    </ol>
  );
}
