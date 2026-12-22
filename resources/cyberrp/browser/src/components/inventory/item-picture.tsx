import { useState, type ReactNode } from 'react';
import type { ItemIcon } from './item-icon';

/**
 * The picture of an item, or `fallback` when it has no icon or the file fails to load (the icon
 * files can be missing at run time). A sheet icon is one cell of a shared sheet: the sheet image
 * is `columns` times the size of the square box, shifted so that the cell fills the box.
 * `className` sizes the box.
 */
export function ItemPicture({ icon, className, fallback }: { icon: ItemIcon | undefined; className: string; fallback: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!icon || failed === icon.src) return <>{fallback}</>;
  const onError = () => setFailed(icon.src);
  if (icon.kind === 'url') {
    return <img src={icon.src} alt="" loading="lazy" data-item-image className={className} onError={onError} />;
  }
  return (
    <div data-item-image className={`${className} relative overflow-hidden`} style={{ containerType: 'size' }}>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden" style={{ width: 'min(100cqw, 100cqh)', height: 'min(100cqw, 100cqh)' }}>
        <img
          src={icon.src}
          alt=""
          loading="lazy"
          className="absolute max-w-none"
          style={{
            width: `${icon.columns * 100}%`,
            height: `${icon.columns * 100}%`,
            left: `${-icon.col * 100}%`,
            top: `${-icon.row * 100}%`,
          }}
          onError={onError}
        />
      </div>
    </div>
  );
}
