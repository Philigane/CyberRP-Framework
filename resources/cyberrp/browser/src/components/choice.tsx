import { useEffect, useId, useRef, useState } from 'react';

/**
 * A list that opens on click (the F7 menus' drop-down). No native <select>:
 * its drop-down never opens in the game's browser.
 */
export function Choice<T extends string>({ label, value, options, choose, hideLabel = false }: {
  label: string; value: T; options: { value: T; label: string }[]; choose(value: T): void;
  /** the label still names the list for screen readers */
  hideLabel?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onOutsideClick(event: MouseEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('click', onOutsideClick, true);
    return () => document.removeEventListener('click', onOutsideClick, true);
  }, [open]);
  function close() {
    setOpen(false);
    button.current?.focus();
  }
  return (
    <div ref={container} className="admin-choice min-w-0 space-y-1.5" onKeyDown={(event) => {
      if (open && event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    }}>
      <p id={id + '-label'} className={hideLabel ? 'sr-only' : 'text-xs uppercase tracking-[0.2em] text-red'}>{label}</p>
      <button ref={button} id={id + '-current'} type="button" className="admin-select text-left"
        aria-labelledby={id + '-label ' + id + '-current'} aria-expanded={open} aria-controls={id + '-options'}
        onClick={() => setOpen(!open)}>
        {options.find((entry) => entry.value === value)?.label} <span aria-hidden className="float-right">▾</span>
      </button>
      <div id={id + '-options'} role="group" aria-labelledby={id + '-label'} hidden={!open} className="admin-choice-options">
        {options.map((entry) => <button type="button" key={entry.value} aria-pressed={entry.value === value}
          onClick={() => { choose(entry.value); close(); }}>{entry.label}</button>)}
      </div>
    </div>
  );
}
