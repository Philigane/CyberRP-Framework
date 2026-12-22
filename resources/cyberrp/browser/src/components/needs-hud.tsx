import { useSnapshot } from 'valtio';
import type { NeedsView } from '../../../shared/needs';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';

// Short health and
// stamina bars, then hunger, thirst and cyberpsychosis icons that fill up from the bottom.
const COLOR = {
  health: '#ff4d5e',
  stamina: '#3ee6b0',
  hunger: '#ffb547',
  thirst: '#4db8ff',
  cyberpsychosis: '#b18cff',
} as const;
const ICON = {
  hunger: 'M6 2v8a3 3 0 0 0 2 2.8V22h2V12.8A3 3 0 0 0 12 10V2h-1.5v7h-1V2h-1v7h-1V2zM17 2c-2 1-3 3.5-3 7v4h2v9h2V2z',
  thirst: 'M12 2.5S5 10.2 5 14.5a7 7 0 0 0 14 0C19 10.2 12 2.5 12 2.5z',
  cyberpsychosis:
    'M12 4C6.5 4 2.5 12 2.5 12S6.5 20 12 20s9.5-8 9.5-8S17.5 4 12 4zm0 12.5a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9zm0-2.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
} as const;
const NEEDS = ['hunger', 'thirst', 'cyberpsychosis'] as const;
const LOW_HEALTH = 25;
const CRITICAL_PSYCHOSIS = 75;
const ICON_SIZE = 30;
const BAR_WIDTH = 216;

type Need = (typeof NEEDS)[number];

function Bar({ field, value, height, label }: { field: 'health' | 'stamina'; value: number; height: number; label: string }) {
  const low = field === 'health' && value < LOW_HEALTH;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="relative overflow-hidden"
      style={{ width: BAR_WIDTH, height, background: 'rgba(255,255,255,.10)' }}
    >
      <div
        className={low ? 'needs-pulse' : undefined}
        style={{ width: value + '%', height: '100%', background: COLOR[field], transition: 'width .35s' }}
      />
    </div>
  );
}

function Glyph({ need, fill }: { need: Need; fill: string }) {
  return (
    <svg viewBox="0 0 24 24" width={ICON_SIZE} height={ICON_SIZE} fill={fill} style={{ display: 'block' }} aria-hidden>
      <path d={ICON[need]} />
    </svg>
  );
}

function NeedIcon({ need, value, label }: { need: Need; value: number; label: string }) {
  const empty = need !== 'cyberpsychosis' && value === 0;
  const critical = empty || (need === 'cyberpsychosis' && value >= CRITICAL_PSYCHOSIS);
  const color = empty ? COLOR.health : COLOR[need];
  // The fade and the pulse sit on two nested elements: on one element the later CSS
  // animation rule wins and the pulse never runs.
  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      data-empty={empty}
      className="needs-fade block"
      style={{ width: ICON_SIZE, height: ICON_SIZE }}
    >
      <span
        className={'relative block' + (critical ? ' needs-pulse' : '')}
        style={{
          width: ICON_SIZE,
          height: ICON_SIZE,
          filter: empty ? `drop-shadow(0 0 4px ${COLOR.health}) drop-shadow(0 0 8px ${COLOR.health})` : undefined,
        }}
      >
        <Glyph need={need} fill={empty ? COLOR.health : 'rgba(255,255,255,.18)'} />
        <span className="absolute inset-0" style={{ clipPath: `inset(${100 - value}% 0 0 0)` }}>
          <Glyph need={need} fill={color} />
        </span>
      </span>
    </span>
  );
}

export function NeedsHud() {
  const { needs, death } = useSnapshot(ui);
  const t = useT();
  if (!needs || death) return null;
  const view = needs as NeedsView;
  const shown = NEEDS.filter((need) => view.show[need]);
  // Fixed height: the bars must not move when the icons appear or go.
  return (
    <div className="pointer-events-none mb-2 flex items-center" style={{ gap: 16, height: ICON_SIZE }}>
      <div>
        <Bar field="health" value={view.health} height={12} label={t('needs.health')} />
        <div style={{ height: 5 }} />
        <Bar field="stamina" value={view.stamina} height={5} label={t('needs.stamina')} />
      </div>
      {shown.length > 0 && (
        <div className="flex" style={{ gap: 12 }}>
          {shown.map((need) => (
            <NeedIcon key={need} need={need} value={view[need]} label={t('needs.' + need)} />
          ))}
        </div>
      )}
    </div>
  );
}
