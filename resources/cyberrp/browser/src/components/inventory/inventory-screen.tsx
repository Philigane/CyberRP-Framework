import { ItemHover } from './item-hover';
import { pickText } from '../../../../shared/locale';
import { ui } from '../../store/ui';
import { OUTFIT } from '../../../../shared/outfit';
import type { HolsterFamily } from '../../../../server/src/inventory/holster';
import { useState } from 'react';
import type { InvView, UiAction } from '../../../../server/src/inventory/schemas';
import { translate, type Locale } from '../../i18n';
import { EquipmentColumn } from './equipment-column';
import { menuActions } from './item-action-list';
import { ItemContextMenu } from './item-context-menu';
import { ItemGrid } from './item-grid';
import { readableItemId } from './item-icon';
import { ProfileButton } from './profile-button';
import { QuickBar } from './quick-bar';

export interface InventoryScreenProps {
  view: InvView;
  holsterFamilies?: Readonly<Record<string, HolsterFamily>>;
  /** localized names of the game items, read in the game by the client */
  names: Record<string, string>;
  selected: number | null;
  locale: Locale;
  busy?: boolean;
  /** i18n key of the last refused action */
  error?: string | null;
  /** virtual view of the profile: whether the server allows it and whether it is on */
  vview?: { allowed: boolean; on: boolean };
  onSelect?(entryId: number): void;
  onAction?(action: UiAction): void;
  onVView?(on: boolean): void;
  onClose?(): void;
}

const noVView = { allowed: false, on: false };

/** Name of an item: RP items carry their labels, game items take the name the game shows. */
export function itemName(view: InvView, names: Record<string, string>, item: string, locale: Locale, metadata?: InvView['entries'][number]['metadata']) {
  if (item === OUTFIT && typeof metadata?.name === 'string') return metadata.name;
  const labels = view.catalog[item]?.labels;
  const label = (labels && Object.keys(labels).length > 0 ? pickText(labels, locale, ui.defaultLocale) : undefined)
    ?? names[item] ?? readableItemId(item);
  return typeof metadata?.plate === 'string' ? label.replaceAll('{plate}', metadata.plate) : label;
}

/** Draws the view the server returned, never a state guessed locally. */
export function InventoryScreen({ view, holsterFamilies = {}, names, selected, locale, busy = false, error, vview = noVView, onSelect, onAction, onVView, onClose }: InventoryScreenProps) {
  const t = (key: string, params?: Record<string, string | number>) => translate(locale, key, params);
  const name = (item: string, metadata?: InvView['entries'][number]['metadata']) => itemName(view, names, item, locale, metadata);
  const act = (action: UiAction) => { if (!busy) onAction?.(action); };
  const [profileOpen, setProfileOpen] = useState(vview.on);
  const toggleProfile = () => {
    const next = !profileOpen;
    setProfileOpen(next);
    if (vview.allowed) onVView?.(next);
  };
  const [menu, setMenu] = useState<{ entryId: number; x: number; y: number } | null>(null);
  const menuEntry = menu ? view.entries.find((e) => e.id === menu.entryId) : undefined;
  const openMenu = (entryId: number, x: number, y: number) => setMenu({ entryId, x, y });

  return (
    <div onContextMenu={(event) => event.preventDefault()} className="fixed inset-0 z-20 grid grid-cols-[30%_1fr_26%] grid-rows-[auto_1fr_auto] gap-4 p-6">
      <header className="col-span-3 flex items-center justify-end gap-4">
        <button type="button" data-action="close" aria-label={t('inventory.close')} title={t('inventory.close')}
          className="border border-line bg-black/65 px-3 py-1 text-fg" onClick={() => onClose?.()}>✕</button>
      </header>

      <div className="col-start-1 row-start-2 flex min-h-0 flex-col justify-start gap-3" data-column="items">
        <div className="relative flex min-h-0 flex-col">
          <ItemGrid view={view} selected={selected} t={t} name={name} onSelect={onSelect} onContext={openMenu} />
          <ProfileButton vview={vview} open={profileOpen} t={t} onToggle={toggleProfile} />
        </div>
        {view.ground.map(pile => {
          const outfit = pile.items.find(e => e.item === OUTFIT);
          return outfit && (
            <button type="button" key={pile.id} disabled={busy} onClick={() => act({ action: 'pickupGround', pileId: pile.id })}
              className="border border-neon bg-black/80 p-2 text-neon enabled:hover:bg-neon/20">
              {t('outfit.pickup', { name: name(OUTFIT, outfit.metadata) })}
            </button>
          );
        })}
        {error && <p role="alert" className="bg-black/65 px-3 py-1 text-sm normal-case text-hot">{t(error)}</p>}
      </div>

      <div className="col-start-3 row-start-2 flex min-h-0 flex-col justify-center">
        <div className="min-h-0 overflow-y-auto">
          {profileOpen && <EquipmentColumn busy={busy} onCreate={name => act({ action: 'outfitCreate', name })} view={view} selected={selected} t={t} name={name} onSelect={onSelect} onContext={openMenu} />}
        </div>
      </div>

      <footer className="col-span-3 row-start-3 flex items-stretch justify-center gap-4">
        <QuickBar view={view} busy={busy} t={t} name={name} act={act} />
      </footer>
      {!menuEntry && <ItemHover view={view} name={name} locale={locale} t={t} families={holsterFamilies} />}
      {menu && menuEntry && (
        <ItemContextMenu x={menu.x} y={menu.y} title={name(menuEntry.item, menuEntry.metadata)} onClose={() => setMenu(null)} onAction={act} t={t}
          actions={menuActions({ view, entry: menuEntry, busy, t, family: holsterFamilies[menuEntry.item], families: holsterFamilies })} />
      )}
    </div>
  );
}
