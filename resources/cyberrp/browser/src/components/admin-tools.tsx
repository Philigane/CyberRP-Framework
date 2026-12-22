import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import catalog from '../../../shared/admin-catalog.json';
import fastTravelData from '../../../shared/fast-travel-points.json';
import { adminRpItems } from '../../../shared/admin-rp-items';
import {
  maximumGive, placeNameMaxLength, weatherStates,
  type AdminPlace, type AdminPlayerEntry, type FastTravelPoint, type PlacesAction, type ToolAction, type Weather,
} from '../../../shared/admin-tools';
import { outcomeStatus } from './admin-outcome';
import { Choice as AdminChoice } from './choice';
import { filterCatalogGroups, indexCatalogGroups, itemCategoryGroups, normalizeCatalogSearch } from './admin-catalog-filter';
import { groupVariants, variantLabel, type VariantGroup, type VariantKind } from './admin-catalog-variants';
import { itemIcon } from './inventory/item-icon';
import { ItemPicture } from './inventory/item-picture';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { ui } from '../store/ui';
import { Button, ErrorLine, Field, TextInput } from './ui';
import { ConfirmButton, type Status } from './ui/feedback';
import { ArrowSelector, Slider } from './ui/native';

const iconRoot = '../../../../freeroam/browser/src/assets/';
const icons = import.meta.glob<string>(
  '../../../../freeroam/browser/src/assets/images/{clothes,consumables,implants,locations,vehicles,weapons}/*.webp',
  { eager: true, query: '?w=320&format=webp&imagetools', import: 'default' },
);

// Inline these small images so CyberMP does not transfer hundreds of resource files.
// Copied by tools/item-icons/build-vehicle-catalog.mjs: only the icons of the catalog.
const vehicleIconRoot = '../generated/';
const vehicleIcons = import.meta.glob<string>(
  '../generated/vehicle-icons/*.webp',
  { eager: true, query: '?inline', import: 'default' },
);
const catalogImage = (image: string) => image.startsWith('vehicle-icons/')
  ? vehicleIcons[vehicleIconRoot + image] : icons[iconRoot + image];

type Run = (action: ToolAction, close?: boolean) => void;
type CatalogEntry = { id: string; name: string; nameFr?: string | undefined; image?: string | undefined; category?: string; dlc?: boolean };
type ToolTab = 'vehicles' | 'items' | 'world';
type Group = VariantGroup<CatalogEntry>;

/** One card per entry, or per variant group with the image and name of its first variant. */
function Cards({ cards, selected, choose, busy }: {
  cards: readonly { key: string; entry: CatalogEntry; name: string; nameFr?: string | undefined; count?: number }[];
  selected?: string | undefined; choose: (key: string) => void; busy: boolean;
}) {
  const t = useT();
  const { locale } = useSnapshot(ui);
  return (
    <div className="admin-card-grid">
      {cards.map(({ key, entry, name, nameFr, count = 1 }) => (
        <button key={key} type="button" disabled={busy}
          aria-pressed={selected === undefined ? undefined : key === selected}
          className="admin-card" onClick={() => choose(key)}>
          {entry.image ? <img src={catalogImage(entry.image)} alt="" loading="lazy" /> :
            <ItemPicture icon={itemIcon('Items.' + entry.id)} className="admin-card-icon"
              fallback={<div className="admin-card-icon admin-card-placeholder" aria-hidden="true">◇</div>} />}
          <span>{locale === 'fr' ? nameFr ?? name : name}</span>
          {count > 1 && <small className="text-xs text-cyan">{t('admin.variants', { count })}</small>}
          {entry.dlc && <small className="text-xs text-neon">DLC</small>}
        </button>
      ))}
    </div>
  );
}

const groupCard = (group: Group) => ({
  key: group.key, entry: group.variants[0]!, name: group.name, nameFr: group.nameFr, count: group.variants.length,
});

function VariantChoice({ group, kind, selected, choose }: {
  group: Group | undefined; kind: VariantKind; selected: string; choose: (id: string) => void;
}) {
  const t = useT();
  const { locale } = useSnapshot(ui);
  const box = useRef<HTMLDivElement>(null);
  const key = group && group.variants.length > 1 ? group.key : undefined;
  // The card grid is long: bring the chooser into view where the admin picked the card.
  useEffect(() => { if (key) box.current?.scrollIntoView?.({ block: 'nearest' }); }, [key]);
  if (!group || group.variants.length < 2) return null;
  return (
    <div ref={box} className="admin-variant-choice">
      <Field as="div" label={t('admin.variant')}>
        <ArrowSelector label={t('admin.variant')} value={selected} onChange={choose}
          options={group.variants.map((variant) => ({ value: variant.id, label: variantLabel(variant, kind, locale) }))} />
      </Field>
    </div>
  );
}

function useCatalog(groups: readonly Group[], grouped = false) {
  const [category, setCategory] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const index = useMemo(() => indexCatalogGroups(groups), [groups]);
  const categories = useMemo(() => Array.from(new Set(groups.flatMap((group) =>
    group.variants.flatMap((entry) => entry.category ? [entry.category] : [])))), [groups]);
  const byVariant = useMemo(() =>
    new Map(groups.flatMap((group) => group.variants.map((entry) => [entry.id, group] as const))), [groups]);
  const subcategories: readonly string[] = grouped
    ? itemCategoryGroups.find((group) => group.id === category)?.categories ?? [] : [];
  const result = useMemo(() => filterCatalogGroups(index, grouped ? { group: category, subcategory } : category, query, page),
    [index, grouped, category, subcategory, query, page]);
  return {
    category, subcategory, query, categories, subcategories, grouped, ...result, setPage,
    /** The group holding this variant id. */
    groupOf: (id: string) => byVariant.get(id),
    /** The variant to preselect when a card is picked: the first one matching the filters. */
    matchOf: (key: string) => result.entries.find((hit) => hit.group.key === key)?.match,
    setCategory: (value: string) => { setCategory(value); setSubcategory(''); setPage(1); },
    setSubcategory: (value: string) => { setSubcategory(value); setPage(1); },
    setQuery: (value: string) => { setQuery(value); setPage(1); },
  };
}

function CatalogPager({ filter }: { filter: ReturnType<typeof useCatalog> }) {
  const t = useT();
  return (
    <div className="admin-catalog-pager">
      <Button tone="ghost" disabled={filter.page <= 1} onClick={() => filter.setPage(filter.page - 1)}>
        {t('admin.previous')}
      </Button>
      <p className="text-sm text-dim" role="status">
        {t('admin.page', { page: filter.page, pages: filter.pageCount, total: filter.total })}
      </p>
      <Button tone="ghost" disabled={filter.page >= filter.pageCount} onClick={() => filter.setPage(filter.page + 1)}>
        {t('admin.next')}
      </Button>
    </div>
  );
}

function CatalogFilters({ filter }: { filter: ReturnType<typeof useCatalog> }) {
  const t = useT();
  return (
    <div className="mb-4 grid grid-cols-2 gap-3">
      <Field label={t('admin.search')}>
        <TextInput value={filter.query} onChange={(event) => filter.setQuery(event.target.value)} />
      </Field>
      <AdminChoice label={t('admin.category')} value={filter.category} choose={filter.setCategory}
        options={[{ value: '', label: t('admin.all') }, ...(filter.grouped ? itemCategoryGroups.map((group) => group.id) : filter.categories).map((value) => ({
          value, label: t((filter.grouped && ['armor', 'firearms', 'melee'].includes(value) ? 'admin.group.' : 'admin.category.') + value),
        }))]} />
      {filter.subcategories.length > 1 && <AdminChoice label={t('admin.subcategory')}
        value={filter.subcategory} choose={filter.setSubcategory}
        options={[{ value: '', label: t('admin.all') }, ...filter.subcategories.map((value) => ({
          value, label: t('admin.category.' + value),
        }))]} />}
    </div>
  );
}

function Vehicles({ run, busy }: { run: Run; busy: boolean }) {
  const [hideDlc, setHideDlc] = useState(false);
  const groups = useMemo(() => groupVariants(
    hideDlc ? catalog.vehicles.filter((entry) => !('dlc' in entry && entry.dlc)) : catalog.vehicles, 'vehicles'), [hideDlc]);
  const filter = useCatalog(groups);
  const [selected, setSelected] = useState('');
  const group = filter.groupOf(selected);
  const vehicle = group?.variants.find((entry) => entry.id === selected);
  const t = useT();
  const { locale } = useSnapshot(ui);
  const spawn = (model: string) => run({ action: 'vehicle', model }, true);
  return (
    <>
      <CatalogFilters filter={filter} />
      <div className="mb-3">
        <Button tone={hideDlc ? 'primary' : 'ghost'} aria-pressed={hideDlc} onClick={() => setHideDlc(!hideDlc)}>
          {t('admin.hideDlc')}
        </Button>
      </div>
      {/* Zero-height sticky anchor: the chooser floats over the grid, which does not move. */}
      {group && vehicle && group.variants.length > 1 && <div className="admin-variant-sticky">
        <div className="admin-item-form admin-variant-float">
          <VariantChoice group={group} kind="vehicles" selected={selected} choose={setSelected} />
          <div className="flex gap-2">
            <Button disabled={busy} className="flex-1" onClick={() => spawn(vehicle.id)}>
              {t('admin.spawnVehicle', { vehicle: variantLabel(vehicle, 'vehicles', locale) })}
            </Button>
            <Button tone="ghost" onClick={() => setSelected('')}>{t('admin.variants.close')}</Button>
          </div>
        </div>
      </div>}
      <Cards cards={filter.entries.map(({ group: hit }) => groupCard(hit))} busy={busy} selected={group?.key}
        choose={(key) => {
          const match = filter.matchOf(key);
          if (!match) return;
          if (filter.groupOf(match.id)?.variants.length === 1) spawn(match.id);
          else setSelected(match.id);
        }} />
      <CatalogPager filter={filter} />
      {filter.entries.length === 0 && <p className="text-sm text-dim">{t('admin.noResults')}</p>}
    </>
  );
}

const giveItems: Group[] = groupVariants<CatalogEntry>([...catalog.items, ...adminRpItems], 'items');

function Items({ run, busy, players, initialTarget }: {
  run: Run; busy: boolean; players: AdminPlayerEntry[];
  initialTarget?: AdminPlayerEntry | undefined;
}) {
  const t = useT();
  const { locale } = useSnapshot(ui);
  const filter = useCatalog(giveItems, true);
  const [selected, setSelected] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [recipient, setRecipient] = useState(initialTarget && !initialTarget.self ? initialTarget.character?.id.toString() ?? '' : '');
  const target = recipient ? players.find((player) => player.character?.id.toString() === recipient)
    : players.find((player) => player.self);
  const group = filter.groupOf(selected);
  const item: CatalogEntry | undefined = group?.variants.find((entry) => entry.id === selected);
  return (
    <>
      <form className="admin-item-form" onSubmit={(event) => {
        event.preventDefault();
        if (!target?.character || !item) return;
        run({ action: 'give', item: item.id, quantity: Number(quantity), playerId: target.id, characterId: target.character.id });
      }}>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <AdminChoice label={t('admin.recipient')} value={recipient} choose={setRecipient} options={[
            { value: '', label: t('admin.self') },
            ...players.flatMap((player) => player.character && !player.self ? [{
              value: String(player.character.id), label: player.character.name + ' (#' + player.id + ')',
            }] : []),
            ...(recipient && !target ? [{ value: recipient, label: t('admin.targetGone') }] : []),
          ]} />
          <Field label={t('admin.quantity')}>
            <TextInput type="number" required min={1} max={maximumGive} step={1}
              value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </Field>
        </div>
        <VariantChoice group={group} kind="items" selected={selected} choose={setSelected} />
        <Button type="submit" disabled={busy || !target?.character || !item} className="w-full">
          {item ? t('admin.giveItem', { item: locale === 'fr' ? item.nameFr ?? item.name : item.name }) : t('admin.pickItem')}
        </Button>
      </form>
      <CatalogFilters filter={filter} />
      <Cards cards={filter.entries.map(({ group: hit }) => groupCard(hit))} selected={group?.key ?? ''} busy={busy}
        choose={(key) => setSelected(filter.matchOf(key)?.id ?? '')} />
      <CatalogPager filter={filter} />
      {filter.entries.length === 0 && <p className="text-sm text-dim">{t('admin.noResults')}</p>}
    </>
  );
}

function World({ run, busy }: { run: Run; busy: boolean }) {
  const t = useT();
  const { clock } = useSnapshot(ui);
  const [scope, setScope] = useState<'server' | 'local'>('local');
  const [hours, setHours] = useState(() => clock?.hours ?? 12);
  const [minutes, setMinutes] = useState(() => clock?.minutes ?? 0);
  const activeWeather = weatherStates.find((entry) => entry === clock?.weather);
  const [weather, setWeather] = useState<Weather>(() => activeWeather ?? weatherStates[0]);
  return (
    <div className="space-y-5">
      <Field as="div" label={t('admin.worldScope')}>
        <ArrowSelector<'server' | 'local'> label={t('admin.worldScope')} value={scope} onChange={setScope}
          options={[{ value: 'local', label: t('admin.worldLocal') }, { value: 'server', label: t('admin.worldServer') }]} />
      </Field>
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        run({ action: 'time', scope, hours, minutes });
      }}>
        <div className="grid grid-cols-2 gap-3">
          <Field as="div" label={t('admin.hours')}>
            <Slider label={t('admin.hours')} min={0} max={23} step={1} value={hours} onChange={setHours} />
          </Field>
          <Field as="div" label={t('admin.minutes')}>
            <Slider label={t('admin.minutes')} min={0} max={59} step={1} value={minutes} onChange={setMinutes} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{t('admin.applyTime')}</Button>
          {scope === 'local' && <Button tone="ghost" disabled={busy}
            onClick={() => run({ action: 'reset', setting: 'time' })}>{t('admin.worldReset')}</Button>}
        </div>
      </form>
      <form className="space-y-2" onSubmit={(event) => {
        event.preventDefault();
        run({ action: 'weather', scope, weather });
      }}>
        <div className="space-y-2">
          {activeWeather && <p className="text-sm text-dim">
            {t('admin.weatherActive', { weather: t('admin.weather.' + activeWeather) })}
          </p>}
          <Field as="div" label={t('admin.weather')}>
            <ArrowSelector<Weather> label={t('admin.weather')} value={weather} onChange={setWeather}
              options={weatherStates.map((value) => ({ value, label: t('admin.weather.' + value) }))} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>{t('admin.applyWeather')}</Button>
          {scope === 'local' && <Button tone="ghost" disabled={busy}
            onClick={() => run({ action: 'reset', setting: 'weather' })}>{t('admin.worldReset')}</Button>}
        </div>
      </form>
    </div>
  );
}

const commands = [
  ['rppos', ''], ['rptp', '<x> <y> <z>'], ['rpnoclip', ''], ['rpinvisible', ''],
  ['rpgodmode', ''], ['rpheal', ''],
  ['unstuck', '[ID]'], ['rpkick', '<ID> <{reason}>'], ['rpban', '<{account}> <{reason}>'],
  ['rpunban', '<{account}>'], ['rpgive', '<ID> <{item}> <{quantity}>'],
] as const;

export function AdminCommandHelp() {
  const t = useT();
  const variables: Record<string, string> = {
    reason: t('admin.kickReason'), account: t('admin.accountId'),
    item: t('admin.sub.items'), quantity: t('admin.quantity'),
  };
  return (
    <>
      <p className="mb-4 text-sm text-dim">{t('admin.commandHelp')}</p>
      <dl className="space-y-3">
        {commands.map(([name, args]) => (
          <div key={name} className="border-b border-line pb-3">
            <dt className="font-mono text-sm text-neon">{[name, args.replace(/\{(\w+)\}/g, (_, id: string) => variables[id] ?? id)].join(' ').trim()}</dt>
            <dd className="text-sm text-dim">{t('admin.command.' + name)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const fastTravelPoints: readonly FastTravelPoint[] = fastTravelData;

/** Accent-, case- and whitespace-insensitive: a no-break space or a double space matches a plain space. */
const foldSearch = (text: string) => normalizeCatalogSearch(text).replace(/[\s\u00a0]+/g, ' ').trim();

/** « Lieux »: a name search over the places saved by the admins, the quick destinations and the fast travel terminals. */
export function AdminLocations({ run, busy, setStatus }: {
  run: (action: ToolAction, close?: boolean) => unknown;
  busy: boolean;
  setStatus: (status: Status | undefined) => void;
}) {
  const t = useT();
  const text = useRef(t);
  text.current = t;
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<AdminPlace[]>([]);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const report = useRef(setStatus);
  report.current = setStatus;

  const call = useCallback(async (action: PlacesAction, success?: string) => {
    try {
      const result = await server.adminTools.places.call(action);
      if (result.ok) setPlaces(result.places);
      if (!result.ok || success) report.current(outcomeStatus(result, text.current, success));
      return result.ok ? result.places : undefined;
    } catch {
      report.current({ kind: 'error', text: text.current('admin.failed') });
      return undefined;
    }
  }, []);
  useEffect(() => { void call({ action: 'list' }); }, [call]);

  async function act(action: PlacesAction, success: string) {
    if (pending) return;
    setPending(true);
    report.current(undefined);
    try {
      if ((await call(action, success)) && action.action === 'save') setName('');
    } finally {
      setPending(false);
    }
  }

  const needle = foldSearch(query);
  const matches = (value: string) => !needle || foldSearch(value).includes(needle);
  const disabled = busy || pending;
  return (
    <div className="space-y-4">
      <Field label={t('admin.search')}>
        <TextInput value={query} maxLength={64} onChange={(event) => setQuery(event.target.value)} />
      </Field>
      <section className="space-y-3" aria-label={t('admin.places.mine')}>
        <h2 className="text-sm text-neon">{t('admin.places.mine')}</h2>
        <form className="flex items-end gap-2" onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) void act({ action: 'save', name: name.trim() }, 'admin.places.saved');
        }}>
          <div className="flex-1">
            <Field label={t('admin.places.name')}>
              <TextInput value={name} maxLength={placeNameMaxLength} disabled={disabled}
                onChange={(event) => setName(event.target.value)} />
            </Field>
          </div>
          <Button type="submit" disabled={disabled || !name.trim()}>{t('admin.places.save')}</Button>
        </form>
        {places.filter((place) => matches(place.name)).map((place) => (
          <div key={place.id} className="flex items-center gap-2 border-l-2 border-neon-dim pl-3">
            <div className="flex-1 normal-case tracking-normal">
              <p className="text-sm text-cyan">{place.name}</p>
              <p className="text-xs text-dim">{place.author}</p>
            </div>
            <Button tone="ghost" disabled={disabled} onClick={async () => {
              if ((await run({ action: 'teleportLocation', location: `place:${place.id}` }, true)) !== false) return;
              // Another admin may have removed it meanwhile: the list catches up and says so.
              const left = await call({ action: 'list' });
              if (left && !left.some((entry) => entry.id === place.id)) report.current({ kind: 'error', text: text.current('admin.places.gone') });
            }}>
              {t('admin.places.go')}
            </Button>
            <ConfirmButton disabled={disabled} resetKey={place.id}
              onConfirm={() => void act({ action: 'remove', id: place.id }, 'admin.places.removed')}>
              {t('admin.places.remove')}
            </ConfirmButton>
          </div>
        ))}
        {places.length === 0 && <p className="text-sm text-dim">{t('admin.places.empty')}</p>}
      </section>
      <details open>
        <summary className="mb-3 cursor-pointer text-sm text-neon">{t('admin.locations')}</summary>
        <Cards cards={catalog.locations.filter((entry) => matches(entry.name))
          .map((entry) => ({ key: entry.id, entry, name: entry.name }))} busy={busy}
          choose={(location) => run({ action: 'teleportLocation', location }, true)} />
      </details>
      <FastTravelList matches={matches} busy={busy}
        go={(id) => run({ action: 'teleportLocation', location: `ft:${id}` }, true)} />
    </div>
  );
}

/** The fast travel terminals of the game, one heading per district. */
function FastTravelList({ matches, busy, go }: { matches: (value: string) => boolean; busy: boolean; go: (id: string) => unknown }) {
  const t = useT();
  const { locale } = useSnapshot(ui);
  const fr = locale === 'fr';
  const districts = new Map<string, { id: string; name: string }[]>();
  for (const point of fastTravelPoints) {
    const name = fr ? point.nameFr : point.name;
    const district = fr ? point.districtFr : point.district;
    if (!matches(name) && !matches(district)) continue;
    districts.set(district, [...districts.get(district) ?? [], { id: point.id, name }]);
  }
  const sorted = [...districts].sort(([a], [b]) => a.localeCompare(b, locale));
  return (
    <section className="space-y-3" aria-label={t('admin.places.fastTravel')}>
      <h2 className="text-sm text-neon">{t('admin.places.fastTravel')}</h2>
      {sorted.map(([district, points]) => (
        <section key={district} aria-label={district}>
          <h3 className="mb-1 text-xs tracking-widest text-dim">{district}</h3>
          <div className="grid grid-cols-2 gap-x-2">
            {points.sort((a, b) => a.name.localeCompare(b.name, locale)).map((point) => (
              <button key={point.id} type="button" className="admin-nav-item" disabled={busy} onClick={() => go(point.id)}>
                {point.name}
              </button>
            ))}
          </div>
        </section>
      ))}
      {sorted.length === 0 && <p className="text-sm text-dim">{t('admin.places.noFastTravel')}</p>}
    </section>
  );
}

export function AdminToolPanel({ tab, run, busy, initialTarget }: {
  tab: ToolTab; run: Run; busy: boolean; initialTarget?: AdminPlayerEntry | undefined;
}) {
  const [players, setPlayers] = useState<AdminPlayerEntry[]>();
  const [failed, setFailed] = useState(false);
  const t = useT();
  useEffect(() => {
    if (tab !== 'items') return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const rows = await server.adminTools.players.call();
        if (!active) return;
        setPlayers(rows?.sort((first, second) => first.id - second.id));
        setFailed(rows === null);
      } catch {
        if (active) setFailed(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 5000);
    return () => { active = false; clearInterval(timer); };
  }, [tab]);
  if (tab === 'vehicles') return <Vehicles run={run} busy={busy} />;
  if (tab === 'world') return <World run={run} busy={busy} />;
  return (
    <>
      {failed && <ErrorLine>{t('admin.playersUnavailable')}</ErrorLine>}
      {!failed && !players && <p role="status" className="text-sm text-dim">{t('admin.loadingPlayers')}</p>}
      {players && <Items players={players} run={run} busy={busy} initialTarget={initialTarget} />}
    </>
  );
}
