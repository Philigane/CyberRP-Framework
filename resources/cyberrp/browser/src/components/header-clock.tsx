import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { formatClock, type WeatherKind, weatherKind } from '../lib/views';
import { ui } from '../store/ui';

const CLOUD = 'M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5 4.75 4.75 0 0 1 17 18z';

function WeatherIcon({ kind }: { kind: WeatherKind }) {
  const common = {
    width: '1.4rem',
    height: '1.4rem',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (kind) {
    case 'clear':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
    case 'rain':
      return (
        <svg {...common}>
          <path d={CLOUD} />
          <path d="M8 20l-1 2M12 20l-1 2M16 20l-1 2" />
        </svg>
      );
    case 'storm':
      return (
        <svg {...common}>
          <path d={CLOUD} />
          <path d="M12 12l-2 4h3l-2 4" />
        </svg>
      );
    case 'fog':
    case 'smog':
      return (
        <svg {...common}>
          <path d="M4 9h16M3 13h18M5 17h14" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d={CLOUD} />
        </svg>
      );
  }
}

/** Night City's local time and weather, pushed by the client script. */
export function HeaderClock() {
  const { clock } = useSnapshot(ui);
  const t = useT();
  const kind = weatherKind(clock?.weather);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs tracking-[0.25em] text-dim">{t('clock.label')}</span>
      <span className="text-5xl font-bold leading-none text-fg">
        {clock ? formatClock(clock.hours, clock.minutes) : '--:--'}
      </span>
      {clock?.weather && (
        <span className="flex items-center gap-2 text-sm tracking-widest text-neon">
          <WeatherIcon kind={kind} />
          {t(`weather.${kind}`)}
        </span>
      )}
    </div>
  );
}
