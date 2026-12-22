import clsx from 'clsx';
import type { ReactNode } from 'react';
import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { parseCreationView, stepCounter, tabNumber } from '../lib/views';
import { ui } from '../store/ui';
import { HeaderClock } from './header-clock';

/**
 * Frame of every creation step: clock, kicker, step title and the numbered
 * tabs. A core step puts its form (and the Back/Next buttons) in `children`;
 * a third-party step renders the frame only (`children` omitted).
 */
export function CreationShell({ title, children }: { title: string; children?: ReactNode }) {
  const snap = useSnapshot(ui);
  const t = useT();
  const { tabs, stepId } = parseCreationView(snap.view as Record<string, unknown>);
  /** "Étape X/4": position of the current step in the creation flow */
  const counter = stepCounter(stepId);

  return (
    <div className="pointer-events-none flex h-screen w-screen">
      <div className="pointer-events-auto flex h-full w-[42rem] flex-col gap-8 p-14">
        <HeaderClock />
        <header className="flex flex-col gap-2">
          <span className="text-sm tracking-[0.3em] text-hot">{t('creation.kicker')}</span>
          <h1 className="text-4xl font-bold tracking-wide">{title}</h1>
        </header>
        {counter && (
          <p className="text-xs tracking-[0.25em] text-dim">
            {t('creation.step_position', { index: counter.index, total: counter.total })}
          </p>
        )}
        <nav aria-label={t('creation.kicker')} className="flex flex-wrap gap-2">
          {tabs.map((tab, i) => (
            <div
              key={tab.id}
              aria-current={tab.state === 'current' ? 'step' : undefined}
              data-state={tab.state}
              className={clsx(
                'cut-sm flex items-center gap-2 border px-4 py-2 text-xs tracking-[0.2em]',
                tab.state === 'current' && 'border-neon bg-neon/10 text-neon',
                tab.state === 'done' && 'border-neon-dim text-neon-dim',
                tab.state === 'todo' && 'border-line text-dim',
              )}
            >
              <span>{tabNumber(i)}</span>
              <span>{tab.title}</span>
              {tab.state === 'done' && <span aria-hidden>✓</span>}
            </div>
          ))}
        </nav>
        {children}
      </div>
    </div>
  );
}
