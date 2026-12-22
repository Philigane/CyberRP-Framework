import { useEffect, useMemo } from 'react';
import { useSnapshot } from 'valtio';
import { useT } from '../hooks/use-t';
import { ui } from '../store/ui';

export function OutfitProgressBar() {
  const { outfitProgress } = useSnapshot(ui);
  const t = useT();
  const startedAt = outfitProgress?.startedAt;
  const ms = outfitProgress?.ms;
  // Keep the negative delay stable across unrelated renders.
  const elapsed = useMemo(() => startedAt === undefined ? 0 : Math.max(0, Date.now() - startedAt), [startedAt]);
  useEffect(() => {
    if (startedAt === undefined || !ms) return;
    const timer = setTimeout(() => {
      if (ui.outfitProgress?.startedAt === startedAt) ui.outfitProgress = null;
    }, Math.max(0, startedAt + ms - Date.now()));
    return () => clearTimeout(timer);
  }, [startedAt, ms]);
  if (startedAt === undefined || !ms) return null;
  if (elapsed >= ms) return null;
  const label = t('outfit.changing');
  return (
    <div className="pointer-events-none fixed bottom-24 left-1/2 z-50 w-64 -translate-x-1/2 border border-line bg-panel/95 px-4 py-2 text-sm normal-case tracking-normal text-fg shadow-lg">
      <style>{'@keyframes outfit-fill { from { transform: scaleX(0) } to { transform: scaleX(1) } }'}</style>
      <p>{label}</p>
      <div className="mt-1.5 h-1 bg-line">
        <div key={startedAt} role="progressbar" aria-label={label} className="h-full origin-left bg-neon"
          style={{ animationName: 'outfit-fill', animationTimingFunction: 'linear', animationFillMode: 'both',
            animationDuration: ms + 'ms', animationDelay: -elapsed + 'ms' }} />
      </div>
    </div>
  );
}
