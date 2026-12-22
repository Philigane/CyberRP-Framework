import { useEffect } from 'react';
import { mp } from './mp';
import clsx from 'clsx';
import { useSnapshot } from 'valtio';
import { back, confirm, selectOrigin } from './actions';
import { translate } from './i18n';
import { originListView } from './lib/origin-list';
import { ui } from './store';

/**
 * Sits to the right of the 42rem column of the cyberrp creation page, which
 * keeps the header and the step tabs; this page lets clicks through elsewhere.
 */
export function App() {
  const snap = useSnapshot(ui);
  const visible = Boolean(snap.payload);
  useEffect(() => {
    if (visible) mp.events.emit('cyberrp:draft-screen-ready', 'origin');
  }, [visible]);
  if (!snap.payload) return null;
  // the pick made on the page, not only the draft's, enables Continue
  const view = originListView(snap.payload, snap.payload.locale, snap.selectedId);
  const selectedId = view.selectedId;
  const origin = snap.payload.origins.find(({ id }) => id === selectedId);
  const locale = snap.payload.locale;
  const label = (key: string) => translate(locale, key);

  return (
    <div className="pointer-events-none fixed inset-y-0 right-0 left-[42rem] flex items-center p-14">
      <section className="cut pointer-events-auto flex max-h-full w-full max-w-[56rem] flex-col gap-6 border border-line bg-panel/90 p-8 backdrop-blur-sm">
        <h2 className="text-2xl font-bold tracking-wide">{view.texts.heading}</h2>
        <ul
          role="radiogroup"
          aria-label={view.texts.heading}
          className="flex flex-col gap-3 overflow-y-auto"
        >
          {view.items.map((f) => {
            const selected = f.id === selectedId;
            return (
              <li key={f.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectOrigin(f.id)}
                  className={clsx(
                    'cut-sm flex w-full items-center gap-4 border px-4 py-3 text-left transition',
                    selected ? 'border-neon bg-neon/10' : 'border-line hover:border-neon-dim',
                  )}
                >
                  {f.logo && <img src={f.logo} alt="" className="h-12 w-12 object-contain" />}
                  <span className="flex flex-col gap-1">
                    <span className={clsx('text-base font-semibold', selected && 'text-neon')}>
                      {f.name}
                    </span>
                    <span className="text-xs normal-case tracking-normal text-dim">
                      {f.description}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {origin && (
          <div className="max-h-60 overflow-y-auto border-t border-line pt-4 text-sm normal-case tracking-normal">
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2">
              <dt className="text-dim">{label('arrival')}</dt>
              <dd>{origin.spawn ?? label('default_arrival')}</dd>
              <dt className="text-dim">{label('appearance')}</dt>
              <dd>
                {origin.restrictions?.length ? (
                  <ul>
                    {origin.restrictions.map(({ name, values }, index) => (
                      <li key={index}>
                        {name} {values.length ? '· ' + values.join(', ') + ' ' + label('blocked') : '· ' + label('unavailable')}
                      </li>
                    ))}
                  </ul>
                ) : label('all_options')}
              </dd>
              <dt className="text-dim">{label('clothing')}</dt>
              <dd>
                {origin.wardrobe?.length ? (
                  <details>
                    <summary>{label('configured_wardrobe')} ({origin.wardrobe.length})</summary>
                    <ul>{origin.wardrobe.map((name, index) => <li key={index}>{name}</li>)}</ul>
                  </details>
                ) : origin.wardrobe ? label('unavailable') : label('default_wardrobe')}
              </dd>
              <dt className="text-dim">{label('starter')}</dt>
              <dd>
                {[
                  ...(origin.money === undefined ? [] : [new Intl.NumberFormat(locale).format(origin.money) + ' €$']),
                  ...(origin.vehicles ?? []),
                  ...(origin.items?.map(({ name, quantity }) => quantity === 1 ? name : quantity + ' × ' + name) ?? []),
                ].join(' · ') || label('no_starter')}
              </dd>
            </dl>
          </div>
        )}
        {snap.error ? (
          <p
            role="alert"
            className="border-l-2 border-hot pl-3 text-sm normal-case tracking-normal text-hot"
          >
            {translate(snap.payload.locale, snap.error)}
          </p>
        ) : (
          !view.canContinue && (
            <p className="text-sm normal-case tracking-normal text-dim">
              {view.texts.selectPrompt}
            </p>
          )
        )}
        <div className="flex justify-between">
          <button
            type="button"
            onClick={back}
            disabled={snap.busy}
            className="cut-sm border border-line px-6 py-2.5 text-sm font-semibold tracking-widest transition enabled:hover:border-neon enabled:hover:text-neon disabled:opacity-40"
          >
            {view.texts.back}
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={!view.canContinue || snap.busy}
            className="cut-sm bg-neon px-6 py-2.5 text-sm font-semibold tracking-widest text-void transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {view.texts.confirm}
          </button>
        </div>
      </section>
    </div>
  );
}
