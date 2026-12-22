import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';

/** F7: the admin announcement on screen, top centre; the next ones wait their turn; hidden while loading. */
export function AnnouncementBanner() {
  const { announcements, loadingScreen, pendingLoading } = useSnapshot(ui);
  const t = useT();
  const current = announcements[0];
  if (loadingScreen || pendingLoading || !current) return null;
  return (
    <div className="pointer-events-none fixed top-8 left-1/2 z-50 w-full max-w-xl -translate-x-1/2 px-4">
      <section
        role="status"
        aria-live="polite"
        className={`cut border ${current.warning ? 'border-yellow' : 'border-red'} bg-panel/95 px-6 py-4 text-center shadow-lg`}
      >
        <h2 className="mb-1 text-sm font-semibold tracking-[0.2em] text-yellow">
          {t(current.warning ? 'admin.announce.bannerWarning' : current.scope === 'server' ? 'admin.announce.bannerServer' : 'admin.announce.bannerPlayer')}
        </h2>
        {/* Written by another person: a plain text node, never markup. */}
        <p className="break-words text-base normal-case tracking-normal text-fg">{current.text}</p>
      </section>
    </div>
  );
}
