import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  effectiveHolster,
  holsterChoice,
  type HolsterFamily,
} from '../../../../server/src/inventory/holster';
import type { InvView } from '../../../../server/src/inventory/schemas';
import { pickText } from '../../../../shared/locale';
import { ui } from '../../store/ui';
import { itemTooltip } from './item-tooltip';

export function placeCard(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  height: number,
) {
  function axis(at: number, size: number, max: number) {
    return Math.max(
      8,
      Math.min(
        max - size - 8,
        at + 16 + size > max - 8 ? at - size - 16 : at + 16,
      ),
    );
  }
  return { left: axis(x, w, width), top: axis(y, h, height) };
}

type Props = {
  view: InvView;
  locale: string;
  families: Readonly<Record<string, HolsterFamily>>;
  name(item: string, metadata?: InvView['entries'][number]['metadata']): string;
  t(key: string): string;
};
export function ItemHover({ view, locale, families, name, t }: Props) {
  const marker = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [tile, setTile] = useState<HTMLElement>();
  const point = useRef({ x: 0, y: 0 });
  function position() {
    const node = card.current;
    if (!node) return;
    const { x, y } = point.current;
    const { left, top } = placeCard(
      x,
      y,
      node.offsetWidth,
      node.offsetHeight,
      window.innerWidth,
      window.innerHeight,
    );
    node.style.transform = 'translate(' + left + 'px,' + top + 'px)';
  }
  useLayoutEffect(position);
  useEffect(() => {
    const root = marker.current!.parentElement!;
    let active: HTMLElement | undefined;
    let timer: ReturnType<typeof setTimeout>;
    function hide() {
      clearTimeout(timer);
      active = undefined;
      setTile(undefined);
    }
    function move(ev: MouseEvent) {
      const next =
        ev.target instanceof Element &&
        ev.target.closest<HTMLElement>('[data-hover-id]');
      if (!next || ev.buttons) return hide();
      point.current = { x: ev.clientX, y: ev.clientY };
      if (next === active) return position();
      hide();
      active = next;
      timer = setTimeout(() => {
        if (next.isConnected) setTile(next);
      }, 150);
    }
    function leave(ev: MouseEvent) {
      if (
        !(
          ev.relatedTarget instanceof Node && active?.contains(ev.relatedTarget)
        )
      )
        hide();
    }
    root.addEventListener('mouseover', move);
    root.addEventListener('mousemove', move);
    root.addEventListener('mouseout', leave);
    const cancel = [
      'dragstart',
      'pointerdown',
      'contextmenu',
      'scroll',
      'mouseleave',
    ];
    for (const kind of cancel)
      root.addEventListener(kind, hide, kind === 'scroll');
    window.addEventListener('resize', position);
    window.addEventListener('blur', hide);
    return () => {
      clearTimeout(timer);
      root.removeEventListener('mouseover', move);
      root.removeEventListener('mousemove', move);
      root.removeEventListener('mouseout', leave);
      for (const kind of cancel)
        root.removeEventListener(kind, hide, kind === 'scroll');
      window.removeEventListener('resize', position);
      window.removeEventListener('blur', hide);
    };
  }, []);
  const e =
    tile?.isConnected &&
    view.entries.find((row) => row.id === Number(tile.dataset.hoverId));
  const anchor = <span hidden ref={marker} />;
  if (!e) return anchor;
  const def = view.catalog[e.item];
  const qty = Number(tile?.dataset.stack) || e.quantity;
  const family = families[e.item];
  const slot = family
    ? effectiveHolster(family, holsterChoice(e.metadata))
    : undefined;
  const label = (key: string) => t('inventory.card.' + key);
  const cat = def?.category;
  const lines = itemTooltip(
    e,
    (item) => name(item, item === e.item ? e.metadata : undefined),
    t,
  ).split('\n');
  const kg = (n: number) =>
    Number(n.toFixed(6)).toLocaleString(locale, { maximumFractionDigits: 6 }) +
    ' kg';
  const description =
    def?.description && pickText(def.description, locale, ui.defaultLocale);
  return (
    <>
      {anchor}
      <div
        ref={card}
        role="tooltip"
        className="pointer-events-none fixed left-0 top-0 z-50 max-h-[calc(100vh-16px)] w-72 max-w-[calc(100vw-16px)] overflow-hidden break-words border border-line border-t-2 border-t-neon bg-black/95 p-4 text-sm normal-case text-fg shadow-xl"
      >
        <div className="flex justify-between gap-2 text-xs uppercase tracking-widest text-neon">
          <span>
            {cat &&
              t(
                'inventory.filter.' +
                  (cat === 'weapon' || cat === 'consumable' ? cat + 's' : cat),
              )}
          </span>
          <span>
            {e.worn
              ? t('inventory.worn')
              : e.equipSlot
                ? t('inventory.equipped')
                : null}
          </span>
        </div>
        <strong className="block text-xl">{lines[0]}</strong>
        <div className="my-2 grid grid-cols-3 gap-1 border-y border-line py-2">
          {[
            [label('quantity'), qty],
            ...(def?.weight === undefined
              ? []
              : [
                  [label('unit'), kg(def.weight)],
                  [label('total'), kg(def.weight * qty)],
                ]),
          ].map(([key, v]) => (
            <div key={key}>
              <div className="text-xs text-dim">{key}</div>
              {v}
            </div>
          ))}
        </div>
        {description && <p className="mb-2 text-dim">{description}</p>}
        {family && (
          <p>
            {label(family)} ·{' '}
            {t('inventory.holsterSlot.' + slot + '.' + family)}
          </p>
        )}
        {Object.entries(def?.effect ?? {}).map(([key, v]) => (
          <p className="text-neon" key={key}>
            {label(key)} {typeof v === 'number' ? (v > 0 ? '+' : '') + v : ''}
          </p>
        ))}
        <p className="whitespace-pre-line">{lines.slice(1).join('\n')}</p>
      </div>
    </>
  );
}
