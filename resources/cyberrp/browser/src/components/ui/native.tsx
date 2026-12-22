import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '../../hooks/use-t';

/** The game's own controls, drawn after its settings menu. All of them are controlled. */

function Arrow({ side, label, onClick, disabled }: {
  side: 'left' | 'right'; label: string; onClick(): void; disabled?: boolean | undefined;
}) {
  return (
    <button type="button" className="rp-arrow" aria-label={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 16 20" aria-hidden>
        <path d={side === 'left' ? 'M14 2 L2 10 L14 18 Z' : 'M2 2 L14 10 L2 18 Z'} />
      </svg>
    </button>
  );
}

export function Toggle({ value, onChange, disabled, label, size }: {
  value: boolean; onChange(v: boolean): void; disabled?: boolean | undefined; label?: string | undefined;
  /** sm: the compact switch of the menus, beside a label on the same line. */
  size?: 'sm' | undefined;
}) {
  const t = useT();
  return (
    <button type="button" role="switch" aria-checked={value} aria-label={label} disabled={disabled}
      className={size === 'sm' ? 'rp-toggle rp-toggle-sm' : 'rp-toggle'} onClick={() => onChange(!value)}>
      <span className="rp-toggle-label">{t(value ? 'ui.yes' : 'ui.no')}</span>
      <span className="rp-toggle-track cut border"><span className="rp-toggle-fill cut border" /></span>
    </button>
  );
}

const maxDots = 12;

export function ArrowSelector<V extends string | number>({ options, value, onChange, label }: {
  options: { value: V; label: string }[]; value: V; onChange(v: V): void; label: string;
}) {
  const t = useT();
  const found = options.findIndex((o) => o.value === value);
  const index = Math.max(0, found);
  // A value gone from the options (a vehicle stored meanwhile) falls back to the shown first option,
  // so no action ever targets a hidden value.
  const fallback = found < 0 ? options[0]?.value : undefined;
  const change = useRef(onChange);
  change.current = onChange;
  useEffect(() => { if (fallback !== undefined) change.current(fallback); }, [fallback]);
  const move = (step: number) => {
    const next = options[(index + step + options.length) % options.length];
    if (next) onChange(next.value);
  };
  return (
    <div className="rp-selector cut-top border" role="group" aria-label={label}>
      <Arrow side="left" label={t('ui.previous')} onClick={() => move(-1)} />
      <div className="rp-selector-value" aria-live="polite">
        <span>{options[index]?.label}</span>
        {/* Past twelve options the dots would overflow: a counter instead. */}
        {options.length > maxDots
          ? <span className="rp-count" aria-hidden>{`${index + 1} / ${options.length}`}</span>
          : <span className="rp-dots" aria-hidden>
            {options.map((o, i) => <i key={o.value} data-active={i === index} />)}
          </span>}
      </div>
      <Arrow side="right" label={t('ui.next')} onClick={() => move(1)} />
    </div>
  );
}

export function Slider({ value, onChange, min, max, step, label }: {
  value: number; onChange(v: number): void; min: number; max: number; step: number; label: string;
}) {
  const t = useT();
  const decimals = String(step).split('.')[1]?.length ?? 0;
  const clamp = (next: number) => Math.min(max, Math.max(min, Number(next.toFixed(decimals))));
  const ratio = max > min ? (value - min) / (max - min) : 0;
  return (
    <div className="rp-selector cut-top border" role="group" aria-label={label}>
      <Arrow side="left" label={t('ui.previous')} disabled={value <= min} onClick={() => onChange(clamp(value - step))} />
      <div className="rp-slider">
        <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
          onChange={(e) => onChange(clamp(+e.target.value))} />
        <span className="rp-slider-value cut border" style={{ left: ratio * 100 + '%', transform: `translateX(${-ratio * 100}%)` }}>
          {value.toFixed(decimals)}
        </span>
      </div>
      <Arrow side="right" label={t('ui.next')} disabled={value >= max} onClick={() => onChange(clamp(value + step))} />
    </div>
  );
}

export function TitleFrame({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rp-title-frame cut border">
      <span>{title}</span>
      {children}
    </div>
  );
}
