import { useState } from 'react';

export function OutfitName({ initial, t, submit, cancel }: {
  initial: string;
  t(key: string): string;
  submit(name: string): void;
  cancel(): void;
}) {
  const [name, setName] = useState(initial);
  return (
    <form className="flex flex-col gap-2 p-2 text-sm normal-case" onSubmit={event => {
      event.preventDefault();
      if (name.trim()) submit(name.trim());
    }} onKeyDown={event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancel(); }
    }}>
      <label className="flex flex-col gap-1 text-dim">
        {t('outfit.name')}
        <input autoFocus required maxLength={32} value={name} onFocus={event => event.target.select()}
          onChange={event => setName(event.target.value)} className="border border-line bg-void/70 px-2 py-1 text-fg" />
      </label>
      <div className="flex gap-2">
        <button type="submit" disabled={!name.trim()} className="border border-neon px-2 py-1 text-neon disabled:opacity-40">{t('common.confirm')}</button>
        <button type="button" onClick={cancel} className="px-2 py-1 text-dim">{t('common.cancel')}</button>
      </div>
    </form>
  );
}
