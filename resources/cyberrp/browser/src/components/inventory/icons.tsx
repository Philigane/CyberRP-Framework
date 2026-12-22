import type { ReactNode } from 'react';
import type { Filter } from './layout';

function Svg({ children, className = 'h-5 w-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      className={className} aria-hidden="true">{children}</svg>
  );
}

export function HangerIcon() {
  return <Svg><path d="M9 6a3 3 0 1 1 3 3v2L2 17v2h20v-2l-10-6" /></Svg>;
}

const FILTER_ICONS: Record<Filter, ReactNode> = {
  all: <><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><rect x="14" y="14" width="6" height="6" /></>,
  weapons: <path d="M3 10h13l3 2v3h-6l-1 3H8l1-3H3z" />,
  clothing: <path d="M8 4l-5 4 3 3 2-1v10h8V10l2 1 3-3-5-4a4 4 0 0 1-8 0z" />,
  consumables: <><path d="M10 3h4v4l3 4v9H7v-9l3-4z" /><path d="M7 13h10" /></>,
  ammo: <><path d="M9 21V9l3-5 3 5v12z" /><path d="M9 14h6" /></>,
  money: <><circle cx="12" cy="12" r="8" /><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6v2m0 8v2" /></>,
  misc: <><path d="M4 8l8-4 8 4v8l-8 4-8-4z" /><path d="M4 8l8 4 8-4M12 12v8" /></>,
};

export function FilterIcon({ filter, className }: { filter: Filter; className?: string }) {
  return <Svg className={className}>{FILTER_ICONS[filter]}</Svg>;
}

export function EyeIcon({ className }: { className?: string }) {
  return <Svg className={className}><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></Svg>;
}

export function ProfileIcon({ className }: { className?: string }) {
  return <Svg className={className}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-7 8-7s8 3 8 7" /></Svg>;
}
