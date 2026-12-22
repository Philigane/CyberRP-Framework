import clsx from 'clsx';
import { useEffect, useState, type ReactNode } from 'react';
import { useT } from '../../hooks/use-t';
import { Button } from '../ui';

export type Status = { kind: 'success' | 'info' | 'warning' | 'error'; text: string };

const STATUS_STYLE: Record<Status['kind'], string> = {
  success: 'border-cyan bg-cyan/10 text-cyan',
  info: 'border-edge bg-fg/5 text-fg',
  warning: 'border-yellow bg-yellow/10 text-yellow',
  error: 'border-red bg-red/10 text-red',
};

const CONFIRM_DELAY_MS = 4000;

/** One feedback line per screen; renders nothing without a status. */
export function StatusLine({ status }: { status?: Status | undefined }) {
  if (!status) return null;
  return (
    <p
      role={status.kind === 'error' ? 'alert' : 'status'}
      className={clsx('border-l-2 px-3 py-2 text-sm normal-case tracking-normal', STATUS_STYLE[status.kind])}
    >
      {status.text}
    </p>
  );
}

/** Two-step button: the first click arms it, the second confirms. Disarms after 4 s or when resetKey changes. */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel,
  disabled,
  resetKey,
  tone = 'danger',
  className,
}: {
  onConfirm(): void;
  children: ReactNode;
  confirmLabel?: string;
  disabled?: boolean;
  resetKey?: unknown;
  tone?: 'danger' | 'ghost';
  className?: string;
}) {
  const t = useT();
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setArmed(false);
  }, [resetKey]);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), CONFIRM_DELAY_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <Button
      tone={tone}
      className={className}
      disabled={disabled}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        onConfirm();
      }}
    >
      {armed ? (confirmLabel ?? t('common.confirm')) : children}
    </Button>
  );
}
