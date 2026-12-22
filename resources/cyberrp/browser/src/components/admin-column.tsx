import { Fragment, useRef } from 'react';
import { TextInput } from './ui';

export type AdminColumnItem = { id: string; label: string; online?: boolean; section?: string };

/** The left column of the F7: the pages of a family, or a list of people or accounts. */
export function AdminColumn({ search, items, selected, onSelect }: {
  search?: { value: string; onChange: (value: string) => void; placeholder: string };
  items: AdminColumnItem[];
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const list = useRef<HTMLDivElement>(null);

  function move(index: number) {
    const item = items[(index + items.length) % items.length];
    if (!item) return;
    onSelect(item.id);
    list.current?.querySelectorAll<HTMLButtonElement>('.admin-nav-item')[items.indexOf(item)]?.focus();
  }

  return (
    <nav className="flex w-44 shrink-0 flex-col gap-2 overflow-y-auto">
      {search && (
        <TextInput
          value={search.value}
          placeholder={search.placeholder}
          aria-label={search.placeholder}
          onChange={(event) => search.onChange(event.target.value)}
        />
      )}
      <div ref={list} className="flex flex-col">
        {items.map((item, index) => (
          <Fragment key={item.id}>
            {item.section !== undefined && item.section !== items[index - 1]?.section && (
              <p className="mt-2 px-3 pb-1 text-xs text-dim">{item.section}</p>
            )}
            <button
              type="button"
              className="admin-nav-item"
              aria-current={item.id === selected ? 'true' : undefined}
              onClick={() => onSelect(item.id)}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                move(index + step);
              }}
            >
              {item.online !== undefined && (
                <span
                  aria-hidden="true"
                  data-online={item.online}
                  className={item.online ? 'size-1.5 shrink-0 rounded-full bg-cyan' : 'h-px w-1.5 shrink-0 bg-dim'}
                />
              )}
              <span className="truncate">{item.label}</span>
            </button>
          </Fragment>
        ))}
      </div>
    </nav>
  );
}
