import clsx from 'clsx';
import { ProfileIcon } from './icons';

export interface ProfileButtonProps {
  vview: { allowed: boolean };
  open: boolean;
  t(key: string, params?: Record<string, string | number>): string;
  onToggle?(): void;
}

/** Opens or closes the profile (gear column, and the virtual view where the server allows it). */
export function ProfileButton({ vview, open, t, onToggle }: ProfileButtonProps) {
  const label = vview.allowed ? t('inventory.profile') : t('inventory.profile.unavailable');
  return (
    <button type="button" data-profile title={label} aria-label={label} aria-pressed={open}
      onClick={() => onToggle?.()}
      className={clsx('absolute -right-5 -top-3 z-10 rounded-full border bg-black p-3', open ? 'border-neon text-neon' : 'border-line text-fg')}>
      <ProfileIcon className="h-6 w-6" />
    </button>
  );
}
