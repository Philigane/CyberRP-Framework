import { HOLO_KINDS, type HoloPinKind } from '../../../../shared/holo-map';
import { FILTER_KEY, readFilters } from './groups';
import { pickText } from '../../../../shared/locale';
import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import { useT } from '../../hooks/use-t';
import { client } from '../../rpc/client';
import { ui } from '../../store/ui';
import { Button, Panel } from '../ui';
import { type District, loadHoloMapData } from './data';
import { districtAt, formatDistance } from './geo';
import { createHoloScene, type GamePoint, type HoloScene } from './scene';

/** A press released within this many pixels is a click, not a drag. */
const CLICK_SLOP = 5;
/** A right click this close to our destination marker removes it. */
const CLEAR_RADIUS = 24;
/** The cursor this close to the destination pin (its tip is the point) shows its tooltip. */
const DESTINATION_HOVER = 22;

const FADE = 'transparent, #000 18%, #000 82%, transparent';
const EDGE_FADE = `linear-gradient(to right, ${FADE}), linear-gradient(to bottom, ${FADE})`;

interface Tip { x: number; y: number; title: string; distance: string | null }

// built on the first open and kept: closing the map only stops its render loop
let kept: HoloScene | null = null;

const close = () => client.holoMap.close.trigger();

/** The holo map "in V's head": a see-through panel over the game, fed by the client script. */
export function HoloMap() {
  const { locale, defaultLocale, holoMap } = useSnapshot(ui);
  const { pose, pins, destination, inputMode } = holoMap;
  const t = useT();
  const host = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<HoloScene | null>(null);
  const [failed, setFailed] = useState(false);
  const [districts, setDistricts] = useState<District[]>([]);
  const [confirm, setConfirm] = useState<GamePoint | null>(null);
  const [tip, setTip] = useState<Tip | null>(null);
  const press = useRef<{ x: number; y: number; button: number } | null>(null);
  const focused = useRef(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Control') {
        if (!event.repeat) client.holoMap.ctrl.trigger();
        return;
      }
      if (event.key !== 'Escape' && event.key !== 'm' && event.key !== 'M') return;
      event.preventDefault();
      if (event.repeat) return;
      // Escape first dismisses the replace confirmation
      if (event.key === 'Escape' && confirm) setConfirm(null);
      else close();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirm]);

  // the unmount is the one close that cannot be missed: forget what belonged to this open,
  // so the next open focuses on the first fresh pose and takes the mouse again
  useEffect(() => () => {
    ui.holoMap.pose = null;
    ui.holoMap.inputMode = 'screen';
  }, []);

  useEffect(() => {
    let live = true;
    let attached: HoloScene | null = null;
    loadHoloMapData()
      .then((data) => {
        if (!live || !host.current) return;
        kept ??= createHoloScene(data);
        kept.attach(host.current);
        attached = kept;
        setDistricts(data.districts);
        setScene(kept);
      })
      .catch(() => { if (live) setFailed(true); });
    return () => {
      live = false;
      attached?.detach();
    };
  }, []);

  useEffect(() => { scene?.setLocale(locale, defaultLocale); }, [scene, locale, defaultLocale]);
  const [hidden,setHidden]=useState(readFilters);
  const [filters,setFilters]=useState(false);
  function toggle(kind:HoloPinKind) {
    const next=hidden.includes(kind)?hidden.filter(k=>k!==kind):[...hidden,kind];
    setHidden(next);
    setTip(null);
    try { localStorage.setItem(FILTER_KEY,JSON.stringify(next)); } catch { /* session only */ }
  }
  useEffect(() => { scene?.setPins(pins.filter(p=>!hidden.includes(p.kind))); }, [scene,pins,hidden]);
  useEffect(() => { scene?.setDestination(destination); }, [scene, destination]);
  useEffect(() => {
    if (!scene) return;
    scene.setPose(pose);
    if (pose && !focused.current) {
      focused.current = true;
      scene.focus(pose);
    }
  }, [scene, pose]);

  const area = useMemo(() => {
    if (!pose) return null;
    const { district, sub } = districtAt(pose.x, pose.y, districts);
    const name = (sub ?? district)?.name;
    return name ? pickText(name, locale, defaultLocale) : null;
  }, [pose, districts, locale, defaultLocale]);

  function onMouseMove(event: MouseEvent) {
    if (!scene) return;
    let title: string | null = null;
    let at: { x: number; y: number; z: number } | null = null;
    const pin = scene.pinAt(event.clientX, event.clientY);
    if (pin) {
      title = pin.label ? pickText(pin.label, locale, defaultLocale) : t(`holoMap.pin.${pin.kind}`);
      if(pin.count) title+=' · ×'+pin.count;
      at = pin;
    } else if (destination && scene.destinationDistance(event.clientX, event.clientY) < DESTINATION_HOVER) {
      title = t(destination.mine ? 'holoMap.destination.mine' : 'holoMap.destination.other');
      at = destination;
    }
    if (title === null || at === null) {
      setTip(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const distance = pose ? formatDistance(Math.hypot(at.x - pose.x, at.y - pose.y, at.z - pose.z)) : null;
    setTip({ x: event.clientX - rect.left, y: event.clientY - rect.top, title, distance });
  }

  function onMouseDown(event: MouseEvent) {
    setTip(null);
    press.current = { x: event.clientX, y: event.clientY, button: event.button };
  }

  function onMouseUp(event: MouseEvent) {
    const start = press.current;
    press.current = null;
    if (!scene || !start || start.button !== event.button) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) >= CLICK_SLOP) return;
    if (event.button === 0) {
      const pin = scene.pinAt(event.clientX, event.clientY);
      const point = pin ? { x: pin.x, y: pin.y, z: pin.z } : scene.pick(event.clientX, event.clientY);
      if (destination && !destination.mine) setConfirm(point);
      else client.holoMap.setDestination.trigger(point);
    } else if (event.button === 2) {
      if (destination?.mine && scene.destinationDistance(event.clientX, event.clientY) < CLEAR_RADIUS) {
        client.holoMap.clearDestination.trigger();
      }
    }
  }

  function replace(yes: boolean) {
    if (yes && confirm) client.holoMap.setDestination.trigger(confirm);
    setConfirm(null);
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
      <div
        data-holo-map-surface
        className="relative"
        style={{ width: '70vw', height: '70vh', pointerEvents: inputMode === 'game' ? 'none' : 'auto' }}
        onMouseDown={onMouseDown}
        onMouseUp={onMouseUp}
        onMouseMove={onMouseMove}
        onMouseLeave={() => setTip(null)}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          ref={host}
          className="absolute inset-0"
          style={{
            opacity: 0.75,
            // the four edges fade out over their outer 18 %: no hard rectangle, the map dissolves
            maskImage: EDGE_FADE,
            WebkitMaskImage: EDGE_FADE,
            maskComposite: 'intersect',
            WebkitMaskComposite: 'source-in',
          }}
        />
        <div className="absolute left-2 top-2 z-10 max-h-[85%] overflow-auto border border-line bg-black/85 text-sm text-fg"
          onMouseDown={e=>e.stopPropagation()} onMouseUp={e=>e.stopPropagation()}
          onMouseMove={e=>{ e.stopPropagation(); setTip(null); }}>
          <button type="button" className="w-full px-3 py-2 text-left text-neon" aria-expanded={filters}
            onClick={()=>setFilters(!filters)}>{t('holoMap.filters')} · {HOLO_KINDS.length-hidden.length}/{HOLO_KINDS.length}</button>
          {filters && <div className="grid grid-cols-2 gap-1 p-2">
            {HOLO_KINDS.map(kind=><button type="button" key={kind} aria-pressed={!hidden.includes(kind)}
              className="px-2 py-1 text-left text-dim aria-pressed:bg-neon/10 aria-pressed:text-neon"
              onClick={()=>toggle(kind)}>{t('holoMap.pin.'+kind)}</button>)}
          </div>}
        </div>
        {!scene && (
          <p role={failed ? 'alert' : 'status'} className={`absolute inset-0 flex items-center justify-center text-sm normal-case ${failed ? 'text-hot' : 'text-neon'}`}>
            {t(failed ? 'holoMap.error' : 'holoMap.loading')}
          </p>
        )}
        {tip && (
          <div
            role="tooltip"
            className="pointer-events-none absolute z-10 flex flex-col rounded border border-neon/60 bg-black/80 px-2 py-1 text-xs normal-case"
            style={{ left: tip.x + 14, top: tip.y + 14 }}
          >
            <span className="text-neon">{tip.title}</span>
            {tip.distance && <span className="text-dim">{tip.distance}</span>}
          </div>
        )}
        {confirm && (
          <div className="absolute inset-0 flex items-center justify-center" onMouseDown={(e) => e.stopPropagation()} onMouseUp={(e) => e.stopPropagation()}>
            <Panel className="flex flex-col gap-4 p-6">
              <p className="text-sm normal-case">{t('holoMap.replace.title')}</p>
              <div className="flex justify-end gap-2">
                <Button tone="ghost" onClick={() => replace(false)}>{t('holoMap.replace.no')}</Button>
                <Button onClick={() => replace(true)}>{t('holoMap.replace.yes')}</Button>
              </div>
            </Panel>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 flex flex-col items-center gap-1 text-xs normal-case">
          <span className="text-sm uppercase tracking-widest text-neon">{area ?? t('holoMap.district.unknown')}</span>
          <span className="text-dim">{t('holoMap.hint')}</span>
        </div>
      </div>
    </div>
  );
}
