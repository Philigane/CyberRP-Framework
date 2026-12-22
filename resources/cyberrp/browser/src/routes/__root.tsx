import { createRootRoute, Outlet, useLocation } from '@tanstack/react-router';
import { useEffect, useLayoutEffect } from 'react';
import { useSnapshot } from 'valtio';
import { NeedsHud } from '../components/needs-hud';
import { DeathOverlay } from '../components/death-screen';
import { AdminMenu } from '../components/admin-menu';
import { CloseViewPrompt } from '../components/close-view-prompt';
import { EmoteMenu } from '../components/emote-menu';
import { HelpPrompts } from '../components/help-prompts';
import { HoloMap } from '../components/holo-map/holo-map';
import { InventoryMenu } from '../components/inventory/inventory-menu';
import { type JobsView, JobsWindow } from '../components/jobs-windows';
import { KeybindsScreen } from '../components/keybinds-screen';
import { LoadingScreen } from '../components/loading-screen';
import { LocaleToggle } from '../components/locale-toggle';
import { OutfitProgressBar } from '../components/outfit-progress';
import { AnnouncementBanner } from '../components/announcement-banner';
import { Notifications } from '../components/notifications';
import { QuickItemHud } from '../components/quick-item-hud';
import { TrunkScreen } from '../components/trunk-screen';
import { UiMenu, type UiMenuView } from '../components/ui-menu';
import { VoiceRangeHud } from '../components/voice-range-hud';
import { MOCK_ROUTES } from '../mock';
import { IS_MP_MOCKED, mp } from '../mp';
import { ui, uiActions } from '../store/ui';
import { UiShowcase } from '../components/showcase';

function Root() {
  const { pathname } = useLocation();
  // nothing to switch while connecting (the language is not known yet) or while playing
  const { death, view, viewVersion, loadingScreen, pendingLoading, screenVersion } =
    useSnapshot(ui);
  const loading =
    loadingScreen ??
    pendingLoading ??
    (screenVersion === 0 || pathname === '/connecting'
      ? { title: 'connecting.title', detail: 'connecting.hint' }
      : null);
  useLayoutEffect(() => {
    document.getElementById('startup-loading')?.remove();
  }, []);
  const step = view.stepId;
  useEffect(() => {
    if (
      (step === 'identity' || step === 'description') &&
      pathname === `/creation/${step}`
    ) {
      mp.events.emit('cyberrp:draft-screen-ready', step);
    }
  }, [pathname, step, screenVersion]);
  const showTags =
    !death &&
    pathname === '/' &&
    view.adminMenu !== true &&
    view.emoteMenu !== true &&
    view.inventoryMenu !== true &&
    view.holoMap !== true &&
    view.jobs === undefined &&
    view.trunk === undefined &&
    view.uiMenu === undefined &&
    view.showcase !== true &&
    view.keybinds === undefined;
  const showToggle = pathname !== '/connecting' && pathname !== '/';

  return (
    <>
      {showToggle && (
        <div className="fixed top-8 right-10 z-10">
          <LocaleToggle />
        </div>
      )}
      {(!IS_MP_MOCKED || view.showcase !== true) && <Outlet />}
      {pathname === '/' && !death && !loading && view.showcase === true && (
        <UiShowcase shortcut={Number(view.shortcut)} onClose={() => {
          if (IS_MP_MOCKED) uiActions.setView({});
          else mp.events.emit('cyberrp:showcase-close');
        }} />
      )}
      {showTags && <PlayerTags />}
      {pathname === '/' && !death && !loading && <CloseViewPrompt />}
      {pathname === '/' && !death && !loading && <HelpPrompts />}
      {pathname === '/' && !death && !loading && (
        <div className="pointer-events-none fixed bottom-6 left-6 z-20">
          <NeedsHud />
          <div className="flex items-end gap-2">
            <VoiceRangeHud />
            <QuickItemHud />
          </div>
        </div>
      )}
      {pathname === '/' && !death && !loading && view.keybinds !== undefined && (
        <KeybindsScreen />
      )}
      {pathname === '/' && view.adminMenu === true && <AdminMenu />}
      {pathname === '/' && view.inventoryMenu === true && <InventoryMenu />}
      {pathname === '/' && view.holoMap === true && <HoloMap />}
      {pathname === '/' && view.jobs !== undefined && (
        <JobsWindow view={view.jobs as JobsView} />
      )}
      {pathname === '/' && typeof view.trunk === 'string' && (
        <TrunkScreen plate={view.trunk} />
      )}
      {pathname === '/' && view.uiMenu !== undefined && (
        <UiMenu
          key={`${(view.uiMenu as UiMenuView).token}:${viewVersion}`}
          view={view.uiMenu as UiMenuView}
        />
      )}
      {pathname === '/' && view.emoteMenu === true && (
        <EmoteMenu current={view.emote} looping={view.emoteLoop === true} consumables={view.consumables !== false} />
      )}
      {loading && <LoadingScreen {...loading} />}
      <Notifications />
      <AnnouncementBanner />
      {!loading && !death && <OutfitProgressBar />}
      {death && !loading && view.adminMenu !== true && <DeathOverlay />}
    </>
  );
}

function PlayerTags() {
  const { playerTags } = useSnapshot(ui);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      {playerTags.map((tag) => (
        <span
          key={tag.id}
          className="player-id-tag"
          style={{ left: `${tag.x}%`, top: `${tag.y}%` }}
        >
          #{tag.id}
        </span>
      ))}
    </div>
  );
}

/** `/` means "no screen" in the game; the dev server lists the screens there instead. */
function NotFound() {
  if (!IS_MP_MOCKED) return null;
  return (
    <ul className="flex flex-col gap-2 p-10 text-neon">
      {MOCK_ROUTES.map((to) => (
        <li key={to}>
          <a href={to} className="hover:underline">
            {to}
          </a>
        </li>
      ))}
      <li className="text-dim">?lang=en | ?errors=1 | ?empty=1</li>
    </ul>
  );
}

export const Route = createRootRoute({
  component: Root,
  notFoundComponent: NotFound,
});
