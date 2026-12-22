import { useEffect, useState } from 'react';
import { useSnapshot } from 'valtio';
import type { DeathView } from '../../../shared/death';
import { translate, type Locale } from '../i18n';
import { ui } from '../store/ui';

export function DeathOverlay() {
  const { death, locale } = useSnapshot(ui);
  const [now, setNow] = useState(Date.now);
  const holding = death?.holdStartedAt != null;
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), holding ? 50 : 250);
    return () => clearInterval(timer);
  }, [holding]);
  return death ? <DeathScreen view={death} locale={locale} now={now} /> : null;
}

export function DeathScreen({ view, locale, now }: { view: DeathView; locale: Locale; now: number }) {
  const seconds = Math.max(0, Math.ceil((view.endsAt - now) / 1000));
  const time = [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':');
  const progress =
    view.holdStartedAt === null
      ? null
      : Math.min(100, Math.max(0, (100 * (now - view.holdStartedAt)) / view.abandonHoldMs));
  const label = translate(locale, 'death.abandon');
  return (
    <section className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-black/85 text-center text-fg">
      <div>
        <h1 className="text-4xl font-semibold uppercase tracking-widest">
          {translate(locale, 'death.title')}
        </h1>
        <p className="mt-8 text-lg">{translate(locale, 'death.wait')}</p>
        <div role="timer" className="mt-2 font-mono text-6xl tabular-nums">
          {time}
        </div>
        <div className="relative mx-auto mt-12 w-fit overflow-hidden border border-line bg-panel px-8 py-4">
          <kbd className="mr-3 border border-line px-2 py-1 font-mono">{view.key}</kbd>
          {label}
          {progress !== null && (
            <div
              role="progressbar"
              aria-label={label}
              aria-valuenow={Math.round(progress)}
              className="absolute bottom-0 left-0 h-1 bg-neon"
              style={{ width: progress + '%' }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
