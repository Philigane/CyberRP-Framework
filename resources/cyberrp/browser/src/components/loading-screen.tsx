import type { LoadingScreenOptions } from '@cyberrp/sdk/types';
import { useT } from '../hooks/use-t';

export function LoadingScreen({ title, detail, progress }: LoadingScreenOptions) {
  const t = useT();
  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <section className="loading-content">
        <h1>{t(title)}</h1>
        {detail && <p>{t(detail)}</p>}
        <progress max={100} value={progress} aria-label={t('loading.progress')} />
      </section>
    </div>
  );
}
