import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { OutfitName } from './outfit-name';
import clsx from 'clsx';
import type { UiAction } from '../../../../server/src/inventory/schemas';
import { clampMenuPosition, clampQuantity, resolveAction, type ActionSpec } from './item-action-list';

export interface ItemContextMenuProps {
  x: number;
  y: number;
  title: string;
  actions: ActionSpec[];
  onAction(action: UiAction): void;
  onClose(): void;
  /** localized text of the quantity and player steps */
  t?(key: string, params?: Record<string, string | number>): string;
}

const itemClass = 'px-2 py-1 text-left text-sm enabled:hover:bg-neon/20 disabled:cursor-not-allowed disabled:opacity-40';

/** Step of a give or a drop that asks something before it is sent. */
interface Pending { spec: ActionSpec; targetId?: number }

/** Quantity step: a number field (1 to the pile) and OK. */
export function QuantityStep({ spec, label, onConfirm }: { spec: ActionSpec; label: string; onConfirm(n: number): void }) {
  const max = spec.askQuantity ?? 1;
  const [value, setValue] = useState('1');
  return (
    <form data-menu-quantity className="flex items-center gap-2 px-2 py-1 text-sm"
      onSubmit={(event) => { event.preventDefault(); onConfirm(clampQuantity(Number(value), max)); }}>
      <label className="flex items-center gap-2">
        {label}
        <input type="number" min={1} max={max} defaultValue={1} autoFocus aria-label={label} onChange={(event) => setValue(event.target.value)}
          className="w-16 border border-line bg-void/70 px-2 py-1" />
      </label>
      <button type="submit" data-menu-ok className="border border-neon px-2 py-1 text-neon">OK</button>
    </form>
  );
}

/** Player step: the names of the players nearby. */
export function PlayerStep({ players, onPick }: { players: { id: number; name: string }[]; onPick(id: number): void }) {
  return (
    <>
      {players.map((p) => (
        <button key={p.id} type="button" role="menuitem" data-menu-player={p.id} onClick={() => onPick(p.id)} className={clsx(itemClass, 'text-fg')}>{p.name}</button>
      ))}
    </>
  );
}

/** Body placement step, with the current choice selected and disabled. */
export function HolsterStep({ choices, onPick }: { choices: ActionSpec[]; onPick(spec: ActionSpec): void }) {
  return <>{choices.map(spec => (
    <button key={spec.key} type="button" role="menuitemradio" aria-checked={spec.tone === 'primary'}
      disabled={spec.disabled} data-menu-holster={spec.key} onClick={() => onPick(spec)}
      className={clsx(itemClass, spec.tone === 'primary' ? 'text-neon' : 'text-fg')}>
      {spec.label}
    </button>
  ))}</>;
}

/** The small menu a right click opens on an item: the only place where an item's actions live. */
export function ItemContextMenu({ x, y, title, actions, onAction, onClose, t = (key) => key }: ItemContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });
  const [pending, setPending] = useState<Pending | null>(null);
  const send = (spec: ActionSpec, choice?: { n?: number; targetId?: number }) => { onAction(resolveAction(spec, choice)); onClose(); };
  const choose = (spec: ActionSpec) => {
    if (spec.kind === 'outfitRename' || spec.chooseHolster || spec.choosePlayer || spec.askQuantity) setPending({ spec });
    else send(spec);
  };
  const picked = (spec: ActionSpec, targetId: number) => {
    if (spec.askQuantity) setPending({ spec, targetId });
    else send(spec, { targetId });
  };

  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (box) setAt(clampMenuPosition(x, y, box.width, box.height, window.innerWidth, window.innerHeight));
  }, [x, y, actions.length, pending]);

  useEffect(() => {
    // capture phase: this Escape closes the menu only, not the whole inventory
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [onClose]);

  return (
    <div ref={ref} role="menu" data-context-menu style={{ left: at.x, top: at.y }} onContextMenu={(event) => event.preventDefault()}
      className="fixed z-30 flex min-w-40 flex-col border border-neon bg-black/85 p-1 normal-case">
      <p className="truncate px-2 py-1 text-xs tracking-widest text-dim">{title}</p>
      {pending?.spec.action.action === 'outfitRename' ? (
        <OutfitName initial={pending.spec.action.name} t={t} cancel={onClose} submit={name => {
          const action = pending.spec.action;
          if (action.action === 'outfitRename') onAction({ ...action, name });
          onClose();
        }} />
      ) : pending?.spec.chooseHolster ? (
        <HolsterStep choices={pending.spec.chooseHolster} onPick={send} />
      ) : pending?.spec.choosePlayer && pending.targetId === undefined ? (
        <PlayerStep players={pending.spec.choosePlayer} onPick={(id) => picked(pending.spec, id)} />
      ) : pending ? (
        <QuantityStep spec={pending.spec} label={t('inventory.count')} onConfirm={(n) => send(pending.spec, { n, targetId: pending.targetId })} />
      ) : actions.map((spec) => (
        <button key={spec.key} type="button" role="menuitem" disabled={spec.disabled} data-menu-action={spec.kind}
          onClick={() => choose(spec)}
          className={clsx(itemClass, spec.tone === 'danger' ? 'text-hot' : 'text-fg')}>
          {spec.label}
        </button>
      ))}
    </div>
  );
}
