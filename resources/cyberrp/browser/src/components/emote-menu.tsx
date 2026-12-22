import { useEffect, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import {
  type EmoteCategory,
  type EmoteId,
  emoteAlias,
  emoteCategories,
  emotePreview,
  emotePreviewStatus,
  emotes,
  getWorkspot,
  isEmote,
} from '../../../shared/emotes';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { ui } from '../store/ui';
import { Button, ErrorLine, Panel, TextInput } from './ui';
import { Toggle } from './ui/native';

const names = Object.entries(emotes).map(([id, entry]) => {
  const spot = getWorkspot(id);
  const file = spot?.workspot.split('\\').at(-1) ?? '';
  const label = file
    .replace(/\.workspot$/, '')
    .replace(/^player_+/, '')
    .replace(/_+/g, ' ');
  return {
    id,
    entry,
    spot,
    label: label.charAt(0).toUpperCase() + label.slice(1),
  };
});

/** How long the pointer rests on a card before its video plays (FiveM-like: the thumbnail first). */
const HOVER_DELAY_MS = 300;

/** One emote: its thumbnail, played as a looping video while hovered. */
function EmoteCard({
  id,
  name,
  title,
  active,
  dlc,
  disabled,
  onSelect,
}: {
  id: EmoteId;
  name: string;
  title: string;
  active: boolean;
  dlc: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const t = useT();
  const preview = emotePreview(id);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hover = (on: boolean) => {
    clearTimeout(timer.current);
    if (!on) setPlaying(false);
    else if (preview) timer.current = setTimeout(() => setPlaying(true), HOVER_DELAY_MS);
  };
  const status = emotePreviewStatus(id);
  const base = './emote-previews/' + preview;
  return (
    <button
      type="button"
      className={'emote-card' + (active ? ' emote-card-active' : '')}
      aria-pressed={active}
      title={title}
      disabled={disabled}
      onClick={onSelect}
      onMouseEnter={() => hover(true)}
      onMouseLeave={() => hover(false)}
      onFocus={() => hover(true)}
      onBlur={() => hover(false)}
    >
      <span className="emote-card-media">
        {preview && playing ? (
          <video src={base + '.webm'} poster={base + '.webp'} autoPlay loop muted playsInline />
        ) : preview ? (
          <img src={base + '.webp'} alt="" loading="lazy" />
        ) : (
          <span className="emote-card-none">
            {t(status === 'fps' ? 'emotes.previewFps' : 'emotes.previewNone')}
          </span>
        )}
      </span>
      <span className="emote-card-name">
        {name}
        {dlc && <small className="ml-1 text-xs text-neon">DLC</small>}
      </span>
    </button>
  );
}

/** Phantom Liberty emotes: they only play when the expansion is installed. */
const isDlc = (workspot: string | undefined) => !!workspot?.startsWith('ep1\\');

export function EmoteMenu({
  current,
  looping,
  consumables = true,
}: {
  consumables?: boolean;
  current: unknown;
  looping: boolean;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active =
    typeof current === 'string' && isEmote(current) ? current : null;
  const [tab, setTab] = useState<EmoteCategory>(() =>
    active ? (emotes[active]?.category ?? 'dance') : 'dance',
  );
  const [search, setSearch] = useState('');
  const [loop, setLoop] = useState(looping);
  const [hideDlc, setHideDlc] = useState(false);
  const [previewOnly, setPreviewOnly] = useState(false);
  const close = () => client.emotes.close.trigger();
  const { locale } = useSnapshot(ui);
  const nameOf = (id: EmoteId, label: string, consumable: boolean) => {
    const alias = emoteAlias(id);
    if (alias) return locale === 'en' ? alias.en : alias.fr;
    return consumable || id === 'dance' || !getWorkspot(id) ? t(`emotes.${id}`) : label;
  };
  const query = search.trim().toLowerCase();
  const visible = names.filter(
    ({ id, entry, spot, label }) =>
      entry.category === tab &&
      (consumables || !spot?.consumable) &&
      (!hideDlc || !isDlc(spot?.workspot)) &&
      (!previewOnly || !!emotePreview(id)) &&
      (!query ||
        [label, spot?.workspot ?? '', t(`emotes.${id}`), emoteAlias(id)?.alias ?? '', emoteAlias(id)?.fr ?? '', emoteAlias(id)?.en ?? ''].some((s) =>
          s.toLowerCase().includes(query),
        )),
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      client.emotes.close.trigger();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function select(emote: EmoteId | null) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const selection =
        emote && loop && getWorkspot(emote)
          ? { emote, loop: true as const }
          : emote;
      setFailed(!(await client.emotes.select.call(selection)));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-start justify-start bg-black/35 px-4 py-4 sm:px-6">
      <Panel className="max-h-full w-full max-w-2xl overflow-y-auto border-t-2 border-t-neon p-4">
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="emote-title"
          aria-busy={busy}
          className="space-y-4"
        >
          <header className="flex items-center justify-between gap-3">
            <h1 id="emote-title" className="text-xl font-semibold text-neon">
              {t('emotes.title')}
            </h1>
            <Button tone="ghost" onClick={close}>
              {t('admin.close')}
            </Button>
          </header>
          <nav
            role="tablist"
            aria-label={t('emotes.title')}
            className="admin-tablist"
          >
            {emoteCategories.map((category, index) => (
              <button
                key={category}
                type="button"
                id={`emote-tab-${category}`}
                role="tab"
                className="admin-tab"
                aria-selected={tab === category}
                aria-controls={`emote-panel-${category}`}
                tabIndex={tab === category ? 0 : -1}
                onClick={() => setTab(category)}
                onKeyDown={(event) => {
                  const next =
                    event.key === 'Home'
                      ? emoteCategories[0]
                      : event.key === 'End'
                        ? emoteCategories[emoteCategories.length - 1]
                        : event.key === 'ArrowLeft'
                          ? emoteCategories[
                              (index + emoteCategories.length - 1) %
                                emoteCategories.length
                            ]
                          : event.key === 'ArrowRight'
                            ? emoteCategories[
                                (index + 1) % emoteCategories.length
                              ]
                            : undefined;
                  if (!next) return;
                  event.preventDefault();
                  setTab(next);
                  document.getElementById(`emote-tab-${next}`)?.focus();
                }}
              >
                {t(`emotes.category.${category}`)}
              </button>
            ))}
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <TextInput
              type="search"
              aria-label={t('emotes.search')}
              placeholder={t('emotes.search')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="min-w-40 flex-1"
            />
            <label className="flex items-center gap-2 text-sm">
              <span aria-hidden="true">{t('emotes.loop')}</span>
              <Toggle size="sm" label={t('emotes.loop')} value={loop} disabled={busy} onChange={setLoop} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <span aria-hidden="true">{t('emotes.previewOnly')}</span>
              <Toggle size="sm" label={t('emotes.previewOnly')} value={previewOnly} onChange={setPreviewOnly} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <span aria-hidden="true">{t('emotes.hideDlc')}</span>
              <Toggle size="sm" label={t('emotes.hideDlc')} value={hideDlc} onChange={setHideDlc} />
            </label>
          </div>
          <div
            className="emote-grid"
            role="tabpanel"
            id={`emote-panel-${tab}`}
            aria-labelledby={`emote-tab-${tab}`}
          >
            {visible.map(({ id, spot, label }) => (
              <EmoteCard
                key={id}
                id={id}
                name={nameOf(id, label, !!spot?.consumable)}
                title={emoteAlias(id)?.alias ?? spot?.workspot ?? id}
                active={active === id}
                dlc={isDlc(spot?.workspot)}
                disabled={busy}
                onSelect={() => void select(id)}
              />
            ))}
            {!visible.length && (
              <p className="text-sm text-dim">{t('admin.noResults')}</p>
            )}
          </div>
          <Button
            tone="ghost"
            disabled={busy || !active}
            className="w-full"
            onClick={() => void select(null)}
          >
            {t('emotes.stop')}
          </Button>
          {failed && <ErrorLine>{t('emotes.failed')}</ErrorLine>}
        </section>
      </Panel>
    </div>
  );
}
