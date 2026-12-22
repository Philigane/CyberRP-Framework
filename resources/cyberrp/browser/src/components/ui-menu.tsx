import clsx from 'clsx';
import { useEffect, useReducer, useRef } from 'react';
import type { MenuItem, MenuValues } from '../../../shared/ui';
import { useT } from '../hooks/use-t';
import { initNav, type NavEvent, navReducer } from '../lib/menu-nav';
import { client } from '../rpc/client';
import { Button, Panel } from './ui';

/** What the client script shows: `def` already in the player's language. */
export interface UiMenuView {
  token: number;
  def: { title: string; subtitle?: string; items: MenuItem[] };
}

const text = (t: unknown): string => (typeof t === 'string' ? t : '');
type KeyEvent = Extract<
  NavEvent,
  { type: 'up' | 'down' | 'left' | 'right' | 'enter' | 'back' }
>['type'];
const KEYS: Record<string, KeyEvent> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Enter: 'enter',
  Backspace: 'back',
};

function ItemValue({
  item,
  values,
  t,
}: {
  item: MenuItem;
  values: MenuValues;
  t: (k: string) => string;
}) {
  const value = values[item.id];
  switch (item.kind) {
    case 'button':
      return item.right ? (
        <span className="text-dim">{text(item.right)}</span>
      ) : null;
    case 'submenu':
      return (
        <span aria-hidden className="text-neon">
          ›
        </span>
      );
    case 'toggle':
      return (
        <span className={value ? 'text-neon' : 'text-dim'}>
          {t(value ? 'uiMenu.on' : 'uiMenu.off')}
        </span>
      );
    case 'choice':
      return (
        <span>
          ‹ {text(item.options.find((o) => o.value === value)?.label)} ›
        </span>
      );
    case 'number':
      return <span>‹ {String(value)} ›</span>;
    case 'text':
      return null;
  }
}

/** Lot 9: the generic menu of resources, in the right column like the jobs windows. */
export function UiMenu({ view }: { view: UiMenuView }) {
  const t = useT();
  const [state, dispatch] = useReducer(navReducer, view.def, initNav);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const { token } = view;
  const menu = state.stack[state.stack.length - 1] ?? view.def;
  const current = menu.items[state.index];

  useEffect(() => {
    const outcome = state.outcome;
    if (!outcome) return;
    if ('selected' in outcome)
      client.uiMenu.select.trigger({
        token,
        item: outcome.selected,
        values: state.values,
      });
    else if ('changed' in outcome)
      client.uiMenu.change.trigger({
        token,
        item: outcome.changed,
        values: state.values,
      });
    else client.uiMenu.close.trigger({ token });
  }, [state, token]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement;
      if (e.key === 'Escape') {
        e.preventDefault();
        client.uiMenu.close.trigger({ token });
        return;
      }
      if (typing) {
        if (e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          (e.target as HTMLElement).blur();
          if (e.key !== 'Enter')
            dispatch({ type: KEYS[e.key] as 'up' | 'down' });
        }
        return;
      }
      const type = KEYS[e.key];
      if (!type) return;
      e.preventDefault();
      const item = menu.items[state.index];
      if (type === 'enter' && item?.kind === 'text' && !item.disabled)
        inputs.current[item.id]?.focus();
      else dispatch({ type });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu, state.index, token]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-end bg-black/35 px-7 py-8 sm:px-12">
      <Panel className="max-h-full w-full max-w-md overflow-y-auto border-t-2 border-t-neon p-6">
        <section
          role="dialog"
          aria-modal="true"
          aria-label={text(menu.title)}
          className="space-y-4"
        >
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-neon">
                {text(menu.title)}
              </h1>
              {menu.subtitle !== undefined && (
                <p className="mt-1 text-sm normal-case tracking-normal text-dim">
                  {text(menu.subtitle)}
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {state.stack.length > 1 && (
                <Button
                  tone="ghost"
                  className="px-3"
                  onClick={() => dispatch({ type: 'back' })}
                >
                  {t('uiMenu.back')}
                </Button>
              )}
              <Button
                tone="ghost"
                className="px-3"
                onClick={() => client.uiMenu.close.trigger({ token })}
              >
                {t('uiMenu.close')}
              </Button>
            </div>
          </header>
          <ul
            role="listbox"
            aria-label={text(menu.title)}
            className="flex flex-col gap-1"
          >
            {menu.items.map((item, index) => (
              <li
                key={item.id}
                role="option"
                aria-selected={index === state.index}
                aria-disabled={item.disabled === true}
                data-kind={item.kind}
                className={clsx(
                  'ui-menu-item flex items-center gap-3 border px-3 py-2 text-sm normal-case tracking-normal',
                  index === state.index
                    ? 'border-neon bg-neon/10 text-fg'
                    : 'border-line bg-black/30',
                  item.disabled ? 'opacity-40' : 'cursor-pointer',
                )}
                onMouseEnter={() => dispatch({ type: 'focus', index })}
                onClick={() => {
                  if (item.disabled) return;
                  dispatch({ type: 'focus', index });
                  if (item.kind === 'text') inputs.current[item.id]?.focus();
                  else if (item.kind !== 'number') dispatch({ type: 'enter' });
                }}
              >
                <span className="min-w-0 flex-1 truncate">
                  {text(item.label)}
                </span>
                {item.kind === 'text' ? (
                  <input
                    ref={(el) => {
                      inputs.current[item.id] = el;
                    }}
                    aria-label={text(item.label)}
                    disabled={item.disabled}
                    className="w-40 border border-line bg-void px-2 py-1 text-sm text-fg outline-none focus:border-neon"
                    maxLength={item.max}
                    value={text(state.values[item.id])}
                    onFocus={() => dispatch({ type: 'focus', index })}
                    onChange={(e) =>
                      dispatch({
                        type: 'set',
                        id: item.id,
                        value: e.target.value,
                      })
                    }
                  />
                ) : (
                  <ItemValue item={item} values={state.values} t={t} />
                )}
              </li>
            ))}
          </ul>
          {current?.description !== undefined && (
            <p className="text-sm normal-case tracking-normal text-dim">
              {text(current.description)}
            </p>
          )}
          <p className="text-xs text-dim">{t('uiMenu.hint')}</p>
        </section>
      </Panel>
    </div>
  );
}
