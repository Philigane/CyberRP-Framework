import { useEffect, useRef, useState } from 'react';
import { useSnapshot } from 'valtio';
import { emotes, getWorkspot } from '../../../shared/emotes';
import { resolveText } from '../../../shared/ui';
import { CORE_CATEGORIES, keyLabel } from '../../../shared/ui-keys';
import { useT } from '../hooks/use-t';
import { client } from '../rpc/client';
import { keybinds } from '../store/keybinds';
import { ui } from '../store/ui';
import { Button, Panel, TextInput } from './ui';
import { StatusLine } from './ui/feedback';
import { Toggle, TitleFrame } from './ui/native';

export function KeybindsScreen() {
  const { view, captured } = useSnapshot(keybinds);
  const { locale } = useSnapshot(ui);
  const t = useT();
  const [capturing, setCapturing] = useState<string>();
  const [conflict, setConflict] = useState<{
    id: string;
    key: string;
    with: string;
  }>();
  const [error, setError] = useState<string>();
  /** Row whose capture was refused (reserved key): the message shows on that row. */
  const [reservedFor, setReservedFor] = useState<string>();
  const [emote, setEmote] = useState(Object.keys(emotes)[0] ?? '');
  const [loop, setLoop] = useState(false);
  const [search, setSearch] = useState('');
  const emoteName = (id: string) =>
    t(`emotes.${id}`) === `emotes.${id}`
      ? getWorkspot(id)
          ?.workspot.split('\\')
          .at(-1)
          ?.replace(/\.workspot$/, '')
          .replace(/^player_+/, '')
          .replace(/_+/g, ' ') || id
      : t(`emotes.${id}`);
  const seen = useRef(captured?.serial);
  const btn = 'px-3 py-1';
  async function bind(id: string, key: string | null, replace = false) {
    setError(undefined);
    try {
      const result = await client.keys.bind.call({ id, key, replace });
      if (!result.ok && result.reason === 'conflict' && key)
        setConflict({ id, key, with: result.with });
      else {
        setConflict(undefined);
        if (!result.ok) setError(t('keys.reserved'));
      }
    } catch {
      setError(t('keys.failed'));
    }
  }
  async function startCapture(id: string) {
    setError(undefined);
    setConflict(undefined);
    setReservedFor(undefined);
    seen.current = keybinds.captured?.serial;
    setCapturing(id);
    try {
      if (!(await client.keys.capture.call({ on: true }))) {
        setCapturing(undefined);
        setError(t('keys.failed'));
      }
    } catch {
      setCapturing(undefined);
      setError(t('keys.failed'));
    }
  }
  useEffect(() => {
    if (!captured || captured.serial === seen.current) return;
    seen.current = captured.serial;
    const id = capturing;
    setCapturing(undefined);
    if (captured.status === 'forbidden') setReservedFor(id);
    else if (captured.status === 'key' && id) void bind(id, captured.key);
  }, [captured]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // While capturing, the page has the keyboard and the game sees no key: the page
      // sends the key's virtual-key code, the numbers EInputKey uses (layout aware).
      if (capturing) {
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat) return;
        void client.keys.captureCode
          .call({ code: event.keyCode })
          .catch(() => setError(t('keys.failed')));
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!capturing) void client.keys.close.call();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [capturing]);
  const categoryName = (
    category: (typeof view.actions)[number]['category'],
  ) => {
    if (
      typeof category === 'string' &&
      CORE_CATEGORIES.some((c) => c === category)
    )
      return t(`keys.category.${category}`);
    return resolveText(category, locale);
  };
  const groups = [
    ...new Set(view.actions.map((a) => categoryName(a.category))),
  ];
  const order = CORE_CATEGORIES.map((c) => t(`keys.category.${c}`));
  groups.sort((a, b) => {
    const ai = order.indexOf(a),
      bi = order.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  async function reset(id?: string) {
    setConflict(undefined);
    setError(undefined);
    try {
      await client.keys.reset.call(id ? { id } : {});
    } catch {
      setError(t('keys.failed'));
    }
  }
  async function addEmote() {
    try {
      if (
        !(await client.keys.addEmote.call({
          emote,
          loop: loop && !!getWorkspot(emote),
        }))
      )
        setError(t('keys.limit'));
    } catch {
      setError(t('keys.failed'));
    }
  }
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('keys.title')}
      className="fixed inset-0 z-30 flex items-start justify-center overflow-auto bg-black/60 px-4 py-4 sm:px-6"
    >
      <Panel className="w-full max-w-5xl space-y-4 border-t-2 border-t-neon p-4">
        <TitleFrame title={t('keys.title')}>
          <Button
            tone="ghost"
            className={btn}
            onClick={() => void client.keys.close.call()}
          >
            {t('keys.close')}
          </Button>
        </TitleFrame>
        <StatusLine status={error ? { kind: 'error', text: error } : undefined} />
        {groups.map((category) => (
          <section key={category} className="space-y-1">
            <h2 className="text-lg text-cyan">{category}</h2>
            {view.actions
              .filter((a) => categoryName(a.category) === category)
              .map((a) => (
                <div
                  key={a.id}
                  className="admin-nav-item flex-wrap gap-3 border-b border-edge/40"
                >
                  <span className="min-w-48 flex-1">
                    {resolveText(a.label, locale)}
                    {a.unavailable && ` — ${t('keys.unavailable')}`}
                  </span>
                  {capturing === a.id ? (
                    <span role="status" className="text-cyan">
                      {t('keys.capture')}
                    </span>
                  ) : (
                    <kbd className="rp-kbd">
                      {a.key ? keyLabel(a.key) : t('keys.none')}
                    </kbd>
                  )}
                  <Button
                    tone="ghost"
                    className={btn}
                    disabled={!!capturing}
                    onClick={() => void startCapture(a.id)}
                  >
                    {t('keys.change')}
                  </Button>
                  <Button
                    tone="ghost"
                    className={btn}
                    disabled={!!capturing}
                    onClick={() => void bind(a.id, null)}
                  >
                    {t('keys.none')}
                  </Button>
                  <Button
                    tone="ghost"
                    className={btn}
                    disabled={!!capturing}
                    title={
                      a.defaultKey ? keyLabel(a.defaultKey) : t('keys.none')
                    }
                    onClick={() => void reset(a.id)}
                  >
                    {t('keys.default')}
                  </Button>
                  {view.emotes.some(
                    (e) => `cyberrp:emote.${e.id}` === a.id,
                  ) && (
                    <Button
                      tone="ghost"
                      className={btn}
                      onClick={() => {
                        void client.keys.removeEmote
                          .call({ id: a.id.slice('cyberrp:emote.'.length) })
                          .catch(() => setError(t('keys.failed')));
                      }}
                    >
                      {t('keys.remove')}
                    </Button>
                  )}
                  {conflict?.id === a.id && (
                    <div className="flex basis-full flex-wrap items-center gap-3">
                      <div className="min-w-48 flex-1">
                        <StatusLine
                          status={{
                            kind: 'error',
                            text: t('keys.conflict').replace(
                              '{action}',
                              resolveText(
                                view.actions.find((a) => a.id === conflict.with)
                                  ?.label ?? conflict.with,
                                locale,
                              ),
                            ),
                          }}
                        />
                      </div>
                      <Button
                        tone="ghost"
                        className={btn}
                        onClick={() =>
                          void bind(conflict.id, conflict.key, true)
                        }
                      >
                        {t('keys.replace')}
                      </Button>
                      <Button
                        tone="ghost"
                        className={btn}
                        onClick={() => setConflict(undefined)}
                      >
                        {t('keys.cancel')}
                      </Button>
                    </div>
                  )}
                  {reservedFor === a.id && (
                    <div className="basis-full">
                      <StatusLine
                        status={{ kind: 'error', text: t('keys.reserved') }}
                      />
                    </div>
                  )}
                </div>
              ))}
          </section>
        ))}
        <section className="space-y-3">
          <h2 className="text-lg text-cyan">{t('keys.addEmote')}</h2>
          {/* No native <select>: its drop-down never opens in the game's browser. */}
          <TextInput
            aria-label={t('keys.searchEmote')}
            placeholder={t('keys.searchEmote')}
            className="max-w-md"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div
            role="listbox"
            aria-label={t('keys.addEmote')}
            className="max-h-60 max-w-md overflow-y-auto border border-edge"
          >
            {Object.keys(emotes)
              .map((id) => ({ id, name: emoteName(id) }))
              .filter(({ name }) =>
                name.toLowerCase().includes(search.trim().toLowerCase()),
              )
              .map(({ id, name }) => (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={id === emote}
                  aria-current={id === emote ? 'true' : undefined}
                  className="admin-nav-item"
                  onClick={() => setEmote(id)}
                >
                  {name}
                </button>
              ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <span aria-hidden="true">{t('keys.loop')}</span>
              <Toggle
                size="sm"
                label={t('keys.loop')}
                value={loop}
                disabled={!getWorkspot(emote)}
                onChange={setLoop}
              />
            </label>
            <Button
              className={btn}
              disabled={!!capturing || view.emotes.length >= view.maxQuickEmotes}
              onClick={() => void addEmote()}
            >
              {t('keys.add')}
            </Button>
            <span className="text-cyan">
              {view.emotes.length}/{view.maxQuickEmotes}
            </span>
          </div>
        </section>
        <Button
          tone="ghost"
          className={btn}
          disabled={!!capturing}
          onClick={() => void reset()}
        >
          {t('keys.resetAll')}
        </Button>
      </Panel>
    </div>
  );
}
