import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { useT } from '../../hooks/use-t';
import { Field, TextInput } from '../ui';

export type PersonOption = {
  kind: 'character' | 'player' | 'organization';
  id: number;
  name: string;
  online?: boolean;
  accountId?: number;
};

const SEARCH_DELAY_MS = 250;
const MIN_QUERY_LENGTH = 2;

type Result = { state: 'idle' } | { state: 'ok'; options: PersonOption[] } | { state: 'failed' };

/** Search-as-you-type picker by name. The caller injects `search`; this component never talks to the server. */
export function PersonPicker({
  label,
  search,
  value,
  onChange,
  multiple = false,
  placeholder,
  disabled,
  onQueryChange,
}: {
  label: string;
  search(query: string): Promise<PersonOption[]>;
  value: PersonOption[];
  onChange(next: PersonOption[]): void;
  multiple?: boolean;
  placeholder?: string;
  disabled?: boolean;
  /** Called with the typed text; empty again once someone is picked. */
  onQueryChange?(query: string): void;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<Result>({ state: 'idle' });
  // The latest `search`, so a new closure from the parent does not restart a pending request.
  const searchRef = useRef(search);
  searchRef.current = search;
  const queryChangeRef = useRef(onQueryChange);
  queryChangeRef.current = onQueryChange;

  useEffect(() => {
    queryChangeRef.current?.(query);
  }, [query]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < MIN_QUERY_LENGTH) {
      setResult({ state: 'idle' });
      return;
    }
    // `live` drops the answer of any request that is no longer the latest one.
    let live = true;
    const timer = setTimeout(() => {
      searchRef.current(text).then(
        (options) => { if (live) setResult({ state: 'ok', options }); },
        () => { if (live) setResult({ state: 'failed' }); },
      );
    }, SEARCH_DELAY_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [query]);

  const sameOne = (a: PersonOption, b: PersonOption) => a.kind === b.kind && a.id === b.id;
  const choices = result.state === 'ok' ? result.options.filter((o) => !value.some((v) => sameOne(v, o))) : [];

  const pick = (option: PersonOption) => {
    if (disabled) return;
    onChange(multiple ? [...value, option] : [option]);
    setQuery('');
    setResult({ state: 'idle' });
  };

  const badge = (o: PersonOption) =>
    o.kind === 'organization' ? t('ui.organization') : o.online ? t('ui.online') : t('ui.offline');

  return (
    <div className="space-y-2">
      <Field label={label}>
        <TextInput
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => setQuery(event.target.value)}
          // Enter must never submit a surrounding form with the previous target.
          onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
        />
      </Field>
      {result.state === 'failed' && <p role="alert" className="text-sm normal-case tracking-normal text-red">{t('ui.searchFailed')}</p>}
      {result.state === 'ok' && choices.length === 0 && (
        <p className="text-sm normal-case tracking-normal text-dim">{t('ui.noMatch')}</p>
      )}
      {choices.length > 0 && (
        <ul role="listbox" className="max-h-40 overflow-y-auto border border-edge bg-panel">
          {choices.map((o) => (
            <li key={`${o.kind}:${o.id}`} role="option" aria-selected={false}>
              <button
                type="button"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm normal-case tracking-normal hover:text-cyan"
                onClick={() => pick(o)}
              >
                <span className="flex-1">{o.name}</span>
                <span className={clsx('text-xs', o.kind !== 'organization' && o.online ? 'text-cyan' : 'text-dim')}>{badge(o)}</span>
                <span className="font-mono text-xs text-dim">#{o.id}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((p) => (
            <li key={`${p.kind}:${p.id}`} className="flex items-center gap-1 border border-cyan px-2 py-1 text-sm normal-case tracking-normal">
              {p.name}
              <button
                type="button"
                aria-label={`${t('ui.remove')} ${p.name}`}
                disabled={disabled}
                className="text-red"
                onClick={() => onChange(value.filter((v) => !sameOne(v, p)))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
