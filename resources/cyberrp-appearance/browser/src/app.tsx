import clsx from 'clsx';
import { type ReactNode, useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useSnapshot } from 'valtio';
import { mp } from './mp';
import { actions, type GarmentArea } from './actions';
import {
  ConfirmBar,
  ErrorArea,
  Tabs,
  btn,
  btnPrimary,
} from './components/feedback';
import { label, type Locale, optionLabel, translate } from './i18n';
import { groupedOptions } from './lib/groups';
import { filterGarments, outfitView, sortGarments, visibleRows } from './lib/outfit';
import { stepCounter } from './lib/steps';
import { ui } from './store';

/**
 * Sits to the right of the 42rem column of the cyberrp creation page and is
 * transparent everywhere else: the mannequin stays visible in the center.
 */
function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none fixed inset-y-0 right-0 left-[42rem] flex items-center justify-end p-14">
      <section className="cut pointer-events-auto flex max-h-full w-full max-w-[34rem] flex-col gap-5 border border-line bg-panel/90 p-8 backdrop-blur-sm">
        {children}
      </section>
    </div>
  );
}

/**
 * Header of the appearance and outfit panels: same kicker, step title and
 * "Étape X/4" indicator as the core creation frame.
 */
function PanelHeader({ stepId, title }: { stepId: string; title: string }) {
  const { locale } = useSnapshot(ui);
  const counter = stepCounter(stepId);
  return (
    <header className="flex flex-col gap-1">
      <span className="text-xs tracking-[0.3em] text-hot">
        {translate(locale, 'kicker')}
      </span>
      <h2 className="text-2xl font-bold tracking-wide">{title}</h2>
      {counter && (
        <p className="text-xs tracking-[0.25em] text-dim">
          {translate(locale, 'step_position', {
            index: counter.index,
            total: counter.total,
          })}
        </p>
      )}
    </header>
  );
}

/**
 * Workstream D — the sex of V's body, at the very beginning of the appearance
 * step. The client switches the body in the open mirror editor; the page only
 * asks for it.
 */
function BodySex({ sex }: { sex: 'male' | 'female' | undefined }) {
  const { locale } = useSnapshot(ui);
  const pick = (value: 'male' | 'female') =>
    clsx(
      'cut-sm border px-3 py-1.5 text-xs font-semibold tracking-widest transition',
      sex === value
        ? 'border-neon text-neon'
        : 'border-line text-dim hover:text-fg',
    );
  return (
    <div className="flex items-center justify-between gap-4 border border-line px-4 py-3">
      <span className="text-xs font-semibold tracking-widest text-dim">
        {translate(locale, 'body_sex')}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => actions.setBodySex('male')}
          className={pick('male')}
        >
          {translate(locale, 'body_sex_male')}
        </button>
        <button
          type="button"
          onClick={() => actions.setBodySex('female')}
          className={pick('female')}
        >
          {translate(locale, 'body_sex_female')}
        </button>
      </div>
    </div>
  );
}

function CameraGestures() {
  const { locale } = useSnapshot(ui);
  useEffect(() => {
    let drag:
      | { id: number; mode: 'rotate' | 'pan'; x: number; y: number }
      | undefined;
    let frame = 0;
    let delta = 0;
    const flush = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (drag && delta) actions.camera(drag.mode, { delta });
      delta = 0;
    };
    const start = (e: PointerEvent) => {
      if (e.button !== 1 && (e.button !== 0 || (!e.ctrlKey && !e.altKey)))
        return;
      e.preventDefault();
      e.stopPropagation();
      const mode = e.button === 0 && e.altKey ? 'pan' : 'rotate';
      document.documentElement.dataset.cameraDrag = mode;
      drag = {
        id: e.pointerId,
        mode,
        x: e.clientX,
        y: e.clientY,
      };
    };
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      delta +=
        drag.mode === 'rotate'
          ? (e.clientX - drag.x) / 35
          : (drag.y - e.clientY) / 260;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!frame) frame = requestAnimationFrame(flush);
    };
    const end = () => {
      flush();
      drag = undefined;
      delete document.documentElement.dataset.cameraDrag;
    };
    const click = (e: MouseEvent) => {
      if (e.ctrlKey || e.altKey) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const wheel = (e: WheelEvent) => {
      if (
        !e.deltaY ||
        (e.target instanceof Element && e.target.closest('section'))
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      actions.camera('zoom', {
        delta: -Math.sign(e.deltaY),
        pointer: {
          x: e.clientX / window.innerWidth,
          y: e.clientY / window.innerHeight,
        },
      });
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', end, true);
    window.addEventListener('pointercancel', end, true);
    window.addEventListener('click', click, true);
    window.addEventListener('blur', end);
    window.addEventListener('wheel', wheel, { capture: true, passive: false });
    return () => {
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', end, true);
      window.removeEventListener('pointercancel', end, true);
      window.removeEventListener('click', click, true);
      window.removeEventListener('blur', end);
      window.removeEventListener('wheel', wheel, true);
      cancelAnimationFrame(frame);
      delete document.documentElement.dataset.cameraDrag;
    };
  }, []);
  return (
    <p className="text-xs text-dim">{translate(locale, 'camera_gestures')}</p>
  );
}
function Appearance() {
  const snap = useSnapshot(ui);
  const locale = snap.locale;
  const [lighting, setLighting] = useState(0);
  const [tab, setTab] = useState<string>('');
  const [confirm, setConfirm] = useState<'random' | 'reset' | null>(null);
  const groups = groupedOptions(snap.editor?.options ?? []);
  const current = groups.find((g) => g.group === tab) ?? groups[0];

  return (
    <Panel>
      <PanelHeader
        stepId="appearance"
        title={translate(locale, 'title_appearance')}
      />
      <BodySex sex={snap.editor?.sex} />
      <fieldset className="flex flex-wrap gap-2 border border-line px-3 py-2">
        <legend className="px-1 text-xs text-dim">
          {translate(locale, 'lighting')}
        </legend>
        {['ambient', 'soft', 'warm'].map((name, index) => (
          <button
            type="button"
            key={name}
            aria-pressed={lighting === index}
            className={clsx(
              'border px-2 py-1 text-xs',
              lighting === index
                ? 'border-neon text-neon'
                : 'border-line text-dim hover:text-fg',
            )}
            onClick={() => {
              setLighting(index);
              mp?.events?.emit('appearance:lighting', index);
            }}
          >
            {translate(locale, 'lighting_' + name)}
          </button>
        ))}
      </fieldset>
      <CameraGestures />
      <Tabs
        tabs={groups.map((g) => ({
          id: g.group,
          text: label(locale, `group_${g.group}`, g.group),
        }))}
        active={current?.group ?? ''}
        onSelect={setTab}
      />
      <ul className="flex flex-col gap-2 overflow-y-auto">
        {current?.options.map((o) => (
          <li
            key={`${o.category}/${o.slot}`}
            className="cut-sm flex items-center justify-between gap-3 border border-line px-4 py-2.5"
          >
            <span className="flex-1 text-sm font-semibold">
              {optionLabel(o.label, locale)}
            </span>
            <span className="max-w-[9rem] truncate text-xs normal-case tracking-normal text-dim">
              {o.name}
            </span>
            <button
              type="button"
              aria-label={translate(locale, 'previous_value')}
              disabled={o.count <= 1}
              onClick={() => actions.change(o.category, o.slot, -1)}
              className="px-2 text-lg text-dim enabled:hover:text-neon disabled:opacity-30"
            >
              ‹
            </button>
            <span className="min-w-[5rem] text-center text-sm tabular-nums">
              {o.index + 1} / {o.count}
            </span>
            <button
              type="button"
              aria-label={translate(locale, 'next_value')}
              disabled={o.count <= 1}
              onClick={() => actions.change(o.category, o.slot, 1)}
              className="px-2 text-lg text-dim enabled:hover:text-neon disabled:opacity-30"
            >
              ›
            </button>
          </li>
        ))}
      </ul>
      {snap.error && (
        <ErrorArea
          errorKey={snap.error}
          locale={locale}
          onRetry={actions.retry}
        />
      )}
      {confirm ? (
        <ConfirmBar
          locale={locale}
          message={translate(
            locale,
            confirm === 'random' ? 'confirm_random' : 'confirm_reset',
          )}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            if (confirm === 'random') actions.random();
            else actions.reset();
          }}
        />
      ) : (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            title={translate(locale, 'random_hint')}
            onClick={() => setConfirm('random')}
            className={btn}
          >
            {translate(locale, 'random')}
          </button>
          <button
            type="button"
            title={translate(locale, 'reset_hint')}
            onClick={() => setConfirm('reset')}
            className={btn}
          >
            {translate(locale, 'reset')}
          </button>
        </div>
      )}
      <div className="flex justify-between">
        <button type="button" onClick={actions.back} className={btn}>
          {translate(locale, 'back')}
        </button>
        <button type="button" onClick={actions.validate} className={btnPrimary}>
          {translate(locale, 'validate')}
        </button>
      </div>
    </Panel>
  );
}

const garmentClass = (selected: boolean) =>
  clsx(
    'cut-sm flex h-full min-h-[6.5rem] w-full flex-col items-center justify-center gap-1 border p-2 text-center transition',
    selected
      ? 'border-neon bg-neon/10 text-neon'
      : 'border-line hover:border-neon-dim',
  );

function GarmentThumbnail({ image, name }: { image?: string | undefined; name: string }) {
  const [failed, setFailed] = useState<string>();
  if (!image || image === failed) {
    return <span className="line-clamp-4 text-xs font-semibold normal-case tracking-normal">{name}</span>;
  }
  return (
    <img
      src={image}
      alt=""
      decoding="async"
      draggable={false}
      onError={() => setFailed(image)}
      className="pointer-events-none h-20 w-full object-contain"
    />
  );
}

function Outfit() {
  const snap = useSnapshot(ui);
  const locale = snap.locale;
  const [tab, setTab] = useState<string>('');
  const pending = snap.wardrobe?.pending === true;
  const areas = useMemo(
    () =>
      outfitView(
        snap.wardrobe?.garments ?? [],
        snap.wardrobe?.selected ?? [],
        snap.wardrobe?.equipped ?? [],
        [...new Set(snap.wardrobe?.garments.map((garment) => garment.area) ?? [])],
      ),
    [snap.wardrobe],
  );
  const current = areas.find((a) => a.area === tab) ?? areas[0];
  const area = current?.area as GarmentArea | undefined;
  const [query, setQuery] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const [windowState, setWindowState] = useState({ scrollTop: 0, viewport: 360 });
  const items = useMemo(
    () => filterGarments(sortGarments(current?.items ?? [], locale), query),
    [current, locale, query],
  );
  const entries = current?.canClear ? [null, ...items] : items;
  const rowHeight = 144;
  const rows = Math.ceil(entries.length / 3);
  const windowRows = visibleRows({ ...windowState, rowHeight, rows });
  useLayoutEffect(() => {
    setQuery('');
  }, [area]);
  useLayoutEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
    setWindowState((state) => ({ ...state, scrollTop: 0 }));
    actions.tryOn(null);
  }, [area, query]);
  useLayoutEffect(() => {
    const element = scroll.current;
    if (!element) return;
    const measure = () =>
      setWindowState({ scrollTop: element.scrollTop, viewport: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  /**
   * Leaving a garment restores the puppet's selection for the area. It is a
   * preview (`tryOn` without a record), not a choice: nothing is written to
   * the server by a hover.
   */
  const revert = () => {
    actions.tryOn(null);
  };
  /** The head and the face are seen closer: the camera moves to the head. */
  const selectArea = (id: string) => {
    revert();
    setTab(id);
    actions.camera('focus', { area: id });
  };

  return (
    <Panel>
      <PanelHeader stepId="outfit" title={translate(locale, 'title_outfit')} />
      <CameraGestures />
      <Tabs
        tabs={areas.map((a) => ({
          id: a.area,
          text: label(locale, `area_${a.area}`, a.area),
        }))}
        active={current?.area ?? ''}
        onSelect={selectArea}
      />
      <p className="text-xs normal-case tracking-normal text-dim">
        {translate(locale, 'outfit_hint')}
      </p>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label={translate(locale, 'outfit_search')}
        placeholder={translate(locale, 'outfit_search')}
        className="w-full shrink-0 border border-line bg-panel px-3 py-2 text-sm normal-case tracking-normal"
      />
      <p role="status" className="text-xs text-dim">
        {translate(locale, items.length === 1 ? 'outfit_result' : 'outfit_results', {
          n: items.length,
        })}
      </p>
      {items.length === 0 && (
        <p className="text-sm text-dim">{translate(locale, 'outfit_no_results')}</p>
      )}
      {current && area ? (
        <div
          ref={scroll}
          className="min-h-0 overflow-y-auto"
          style={{ height: 432 }}
          onScroll={(event) =>
            setWindowState({
              scrollTop: event.currentTarget.scrollTop,
              viewport: event.currentTarget.clientHeight,
            })
          }
          onMouseLeave={revert}
        >
          <ul className="relative" style={{ height: rows * rowHeight }}>
            {entries.slice(windowRows.start * 3, windowRows.end * 3).map((g, offset) => {
              const index = windowRows.start * 3 + offset;
              const style = {
                position: 'absolute' as const,
                top: Math.floor(index / 3) * rowHeight,
                left: `${((index % 3) * 100) / 3}%`,
                width: '33.333333%',
                height: rowHeight,
                padding: '0 6px 12px',
              };
              return g === null ? (
                <li key="none" style={style}>
                  <button
                    type="button"
                    aria-pressed={current.noneActive}
                    disabled={pending}
                    onMouseEnter={revert}
                    onFocus={revert}
                    onBlur={revert}
                    onClick={() => actions.choose(null, area)}
                    className={garmentClass(current.noneActive)}
                  >
                    <span className="text-xs font-semibold normal-case tracking-normal">
                      {translate(locale, 'nothing_in_slot')}
                    </span>
                  </button>
                </li>
              ) : (
                <li key={g.record} style={style}>
                  <button
                    type="button"
                    aria-pressed={g.selected}
                    aria-label={g.name}
                    title={g.name}
                    disabled={pending}
                    onMouseEnter={() => actions.tryOn(g.record)}
                    onMouseLeave={revert}
                    onFocus={() => actions.tryOn(g.record)}
                    onBlur={revert}
                    onClick={() => actions.choose(g.record, area as GarmentArea)}
                    className={garmentClass(g.selected)}
                  >
                    <GarmentThumbnail image={g.image} name={g.name} />
                    {g.equipped && !g.selected && (
                      <span className="text-[0.6rem] uppercase tracking-widest text-neon">
                        {translate(locale, 'worn')}
                      </span>
                    )}
                    {g.selected && (
                      <span className="text-[0.6rem] uppercase tracking-widest text-neon-dim">
                        {translate(locale, 'selected_badge')}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-dim">{translate(locale, 'outfit_empty')}</p>
      )}
      {snap.error && <ErrorArea errorKey={snap.error} locale={locale} onRetry={actions.retry} />}
      <div className="flex justify-between">
        <button type="button" onClick={actions.back} className={btn}>
          {translate(locale, 'back')}
        </button>
        <button
          type="button"
          onClick={actions.validateOutfit}
          disabled={pending}
          className={btnPrimary}
        >
          {translate(locale, 'next')}
        </button>
      </div>
    </Panel>
  );
}

/** Full screen loading (restoration), over anything. */
function Cover() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-auto fixed inset-0 bg-void"
    />
  );
}

export function App() {
  const snap = useSnapshot(ui);
  const ready = snap.screen === 'none' ? (snap.error ? 'appearance-error' : undefined) : snap.screen;
  useEffect(() => {
    if (ready) mp.events.emit('cyberrp:draft-screen-ready', ready);
  }, [ready]);
  return (
    <>
      {snap.screen === 'none' && snap.error && (
        <Panel>
          <ErrorArea errorKey={snap.error} locale={snap.locale} onRetry={actions.retry} />
          <button className={btn} type="button" onClick={actions.back}>{translate(snap.locale, 'back')}</button>
        </Panel>
      )}
      {snap.screen === 'appearance' && <Appearance />}
      {snap.screen === 'outfit' && <Outfit />}
      {snap.cover && <Cover />}
    </>
  );
}
