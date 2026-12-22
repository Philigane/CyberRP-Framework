import type { ReactNode } from 'react';
import { useT } from '../../hooks/use-t';
export function Sample({ name, children }: { name: string; children: ReactNode }) {
  const t = useT();
  return (
    <div className="sc-sample">
      <div className="sc-caption">{t('showcase.' + name)}</div>
      {children}
    </div>
  );
}
