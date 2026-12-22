import type { ReactNode } from 'react';
import clsx from 'clsx';
import { label, type Locale, translate } from '../i18n';
import { isServerRefusal, retryKind } from '../lib/errors';

const btn =
  'cut-sm border border-line px-6 py-2.5 text-sm font-semibold tracking-widest transition enabled:hover:border-neon enabled:hover:text-neon disabled:opacity-40';
const btnPrimary =
  'cut-sm bg-neon px-6 py-2.5 text-sm font-semibold tracking-widest text-void transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40';

/** The tabs of the groups (appearance) and of the slots (wardrobe). */
export function Tabs({
  tabs,
  active,
  onSelect,
}: {
  tabs: { id: string; text: string }[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          onClick={() => onSelect(t.id)}
          className={clsx(
            'cut-sm border px-3 py-1.5 text-xs font-semibold tracking-widest transition',
            t.id === active ? 'border-neon text-neon' : 'border-line text-dim hover:text-fg',
          )}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}

/**
 * The error of the last action: what failed, and the Retry button that
 * repeats it. A refusal of the server is told apart from a failure that never
 * reached it: the texts differ.
 */
export function ErrorArea({
  errorKey,
  locale,
  onRetry,
}: {
  errorKey: string;
  locale: Locale;
  onRetry?: () => void;
}) {
  const refusal = isServerRefusal(errorKey);
  const detail = translate(locale, errorKey);
  const kind = retryKind(errorKey);
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 border-l-2 border-hot pl-3 text-sm normal-case tracking-normal text-hot"
    >
      <span className="flex flex-col gap-0.5">
        <span>{refusal ? translate(locale, 'server_refused') : detail}</span>
        {refusal && <span className="text-xs text-dim">{detail}</span>}
      </span>
      {onRetry && kind !== 'none' && (
        <button type="button" onClick={onRetry} className={btn}>
          {translate(locale, 'retry')}
        </button>
      )}
    </div>
  );
}

/** Confirmation asked before a destructive or randomizing action. */
export function ConfirmBar({
  locale,
  message,
  onConfirm,
  onCancel,
}: {
  locale: Locale;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      role="alertdialog"
      className="flex items-center justify-between gap-4 border border-line px-4 py-2.5 text-sm normal-case tracking-normal"
    >
      <span>{message}</span>
      <span className="flex shrink-0 gap-2">
        <button type="button" className={btn} onClick={onCancel}>
          {translate(locale, 'confirm_no')}
        </button>
        <button type="button" className={btnPrimary} onClick={onConfirm}>
          {translate(locale, 'confirm_yes')}
        </button>
      </span>
    </div>
  );
}


/** A small square button of the camera bar. */
export function ToolButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="cut-sm border border-line px-3 py-1.5 text-xs font-semibold tracking-widest text-dim transition enabled:hover:border-neon enabled:hover:text-neon disabled:opacity-30"
    >
      {label}
    </button>
  );
}

/** The bar that turns and zooms the camera on V. */
export function CameraBar({
  locale,
  onRotate,
  onZoom,
  onReset,
}: {
  locale: Locale;
  onRotate: (delta: number) => void;
  onZoom: (delta: number) => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs tracking-widest text-dim">{translate(locale, 'camera_title')}</span>
      <ToolButton label={translate(locale, 'camera_rotate_left')} onClick={() => onRotate(-15)} />
      <ToolButton label={translate(locale, 'camera_rotate_right')} onClick={() => onRotate(15)} />
      <ToolButton label={translate(locale, 'camera_zoom_out')} onClick={() => onZoom(-1)} />
      <ToolButton label={translate(locale, 'camera_zoom_in')} onClick={() => onZoom(1)} />
      <ToolButton label={translate(locale, 'camera_reset')} onClick={onReset} />
    </div>
  );
}

/** The label of a group tab or of a slot tab, in the language of the page. */
export function tabLabel(locale: Locale, key: string, fallback: string): string {
  return label(locale, key, fallback);
}

export { btn, btnPrimary };
export type { ReactNode };
