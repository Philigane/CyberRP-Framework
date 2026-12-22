import clsx from 'clsx';
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  TextareaHTMLAttributes,
} from 'react';

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={clsx('cut border border-edge bg-panel/90 backdrop-blur-sm', className)}>
      {children}
    </div>
  );
}

type Tone = 'primary' | 'ghost' | 'danger';

export function Button({
  tone = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone }) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'cut-sm px-6 py-2.5 text-sm font-semibold tracking-widest transition disabled:cursor-not-allowed disabled:opacity-40',
        tone === 'primary' && 'bg-yellow text-void enabled:hover:brightness-110',
        tone === 'ghost' &&
          'border border-edge bg-void/80 text-red enabled:hover:border-cyan enabled:hover:text-cyan enabled:focus-visible:border-cyan enabled:focus-visible:text-cyan',
        tone === 'danger' && 'bg-red text-void enabled:hover:brightness-110',
        className,
      )}
    />
  );
}

/**
 * A row of buttons where one is chosen: the game's page cannot open the list of
 * a native `<select>`, so every choice is shown at once.
 */
export function Choices<V extends string | number>({ options, value, onChange, disabled, label }: {
  options: { value: V; label: string }[]; value: V; onChange(value: V): void; disabled?: boolean; label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map(o => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} disabled={disabled}
          data-choice={String(o.value)} onClick={() => { if (o.value !== value) onChange(o.value); }}
          className={clsx('cut-sm border px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40',
            o.value === value ? 'border-cyan bg-cyan/15 text-cyan' : 'border-edge text-red enabled:hover:border-cyan enabled:hover:text-cyan')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

const fieldClass =
  'w-full cut-sm border border-edge bg-void/70 px-4 py-2.5 text-base normal-case tracking-normal text-fg outline-none transition placeholder:text-dim/60 focus:border-cyan';

export function TextInput({
  invalid,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return (
    <input
      {...props}
      className={clsx(fieldClass, invalid && 'border-red focus:border-red', className)}
    />
  );
}

export function TextArea({
  invalid,
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      {...props}
      className={clsx(
        fieldClass,
        'resize-none',
        invalid && 'border-red focus:border-red',
        className,
      )}
    />
  );
}

export function Field({
  label,
  error,
  hint,
  children,
  as: Root = 'label',
}: {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  children: ReactNode;
  /** div around controls made of buttons (arrow selector): a label would forward a click on it to the first arrow. */
  as?: 'label' | 'div';
}) {
  return (
    <Root className="flex flex-col gap-1.5">
      <span className="text-xs uppercase tracking-[0.2em] text-red">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="text-xs normal-case tracking-normal text-red">
          {error}
        </span>
      ) : hint ? (
        <span className="text-xs normal-case tracking-normal text-dim">{hint}</span>
      ) : null}
    </Root>
  );
}

export function ErrorLine({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="border-l-2 border-red bg-red/10 px-3 py-2 text-sm normal-case tracking-normal text-red"
    >
      {children}
    </p>
  );
}
