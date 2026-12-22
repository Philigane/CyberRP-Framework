import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AdminPlayerEntry } from '../../../shared/admin-tools';
import { useT } from '../hooks/use-t';
import { server } from '../rpc/server';
import { AdminColumn, type AdminColumnItem } from './admin-column';
import type { AdminRun } from './admin-menu';
import { searchCharacters } from './admin-people';
import { Button, ErrorLine, Field, TextInput } from './ui';
import { ConfirmButton, type Status } from './ui/feedback';
import type { PersonOption } from './ui/person-picker';

const SEARCH_DELAY_MS = 250;

type Selection =
  | { kind: 'player'; player: AdminPlayerEntry }
  | { kind: 'character'; character: PersonOption };

const playerItem = (player: AdminPlayerEntry) => `player:${player.id}`;
const characterItem = (character: PersonOption) => `character:${character.id}`;
const playerName = (player: AdminPlayerEntry) => player.character?.name ?? player.nickname;

/** The « Players » family: online players and offline characters on the left, the chosen one's sheet on the right. */
export function AdminPlayers({ run, busy, setStatus, gift, frame }: {
  run: AdminRun;
  busy: boolean;
  setStatus: (status?: Status) => void;
  /** Opens Items with this player as the target. */
  gift: (player: AdminPlayerEntry) => void;
  /** Lays out the column and the detail in the menu. */
  frame: (column: ReactNode, detail: ReactNode) => ReactNode;
}) {
  const t = useT();
  const [players, setPlayers] = useState<AdminPlayerEntry[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  const [offline, setOffline] = useState<PersonOption[]>([]);
  const [selection, setSelection] = useState<Selection>();
  const mounted = useRef(true);

  const reload = useCallback(async () => {
    try {
      const rows = await server.adminTools.players.call();
      if (!mounted.current) return;
      setPlayers(rows?.sort((first, second) => first.id - second.id));
      setFailed(rows === null);
    } catch {
      if (mounted.current) setFailed(true);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => { mounted.current = false; };
  }, [reload]);

  // Offline characters come from the server, once the admin stops typing.
  useEffect(() => {
    const text = query.trim();
    setOffline([]);
    if (!text) return;
    let active = true;
    const timer = setTimeout(() => {
      searchCharacters(text)
        .then((found) => { if (active) setOffline(found); })
        .catch(() => {});
    }, SEARCH_DELAY_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  const needle = query.trim().toLowerCase();
  const online = (players ?? []).filter((player) => !needle
    || player.nickname.toLowerCase().includes(needle)
    || (player.character?.name.toLowerCase().includes(needle) ?? false));
  const playing = new Set((players ?? []).flatMap((player) => (player.character ? [player.character.id] : [])));
  const absent = needle ? offline.filter((character) => !playing.has(character.id)) : [];

  const items: AdminColumnItem[] = [
    ...online.map((player) => ({ id: playerItem(player), label: playerName(player), online: true })),
    ...absent.map((character) => ({
      id: characterItem(character), label: character.name, online: false, section: t('admin.players.offline'),
    })),
  ];

  function choose(id: string) {
    setStatus(undefined);
    const player = online.find((entry) => playerItem(entry) === id);
    if (player) return setSelection({ kind: 'player', player });
    const character = absent.find((entry) => characterItem(entry) === id);
    if (character) setSelection({ kind: 'character', character });
  }

  const selected = selection && (selection.kind === 'player' ? playerItem(selection.player) : characterItem(selection.character));

  return frame(
    <AdminColumn
      search={{ value: query, onChange: setQuery, placeholder: t('admin.players.search') }}
      items={items}
      selected={selected}
      onSelect={choose}
    />,
    selection ? (
      <PlayerSheet key={selected} selection={selection} run={run} busy={busy} setStatus={setStatus}
        gift={gift} kicked={() => void reload()} />
    ) : failed ? (
      <ErrorLine>{t('admin.playersUnavailable')}</ErrorLine>
    ) : !players ? (
      <p role="status" className="text-sm text-dim">{t('admin.loadingPlayers')}</p>
    ) : (
      <p className="text-sm text-dim">{t('admin.players.pick')}</p>
    ),
  );
}

function PlayerSheet({ selection, run, busy, setStatus, gift, kicked }: {
  selection: Selection;
  run: AdminRun;
  busy: boolean;
  setStatus: (status: Status) => void;
  gift: (player: AdminPlayerEntry) => void;
  kicked: () => void;
}) {
  const t = useT();
  const [reason, setReason] = useState('');
  const player = selection.kind === 'player' ? selection.player : undefined;
  const character = player?.character;
  // Ban and unban act on the account behind the character.
  const accountId = selection.kind === 'player' ? character?.accountId : selection.character.accountId;
  const name = selection.kind === 'player' ? playerName(selection.player) : selection.character.name;

  function kick() {
    const text = reason.trim();
    if (!player) return;
    if (!text) {
      setStatus({ kind: 'error', text: t('admin.kickReasonRequired') });
      return;
    }
    void run({ action: 'kick', playerId: player.id, reason: text }, false).then((ok) => {
      if (!ok) return;
      setReason('');
      kicked();
    });
  }

  function updateBan(ban: boolean) {
    const text = reason.trim();
    if (accountId === undefined) return;
    if (ban && !text) {
      setStatus({ kind: 'error', text: t('admin.banReasonRequired') });
      return;
    }
    void run(ban ? { action: 'ban', accountId, reason: text } : { action: 'unban', accountId }, false)
      .then((ok) => { if (ok) setReason(''); });
  }

  const facts: [string, string][] = selection.kind === 'player'
    ? [
      [t('admin.players.nickname'), selection.player.nickname],
      [t('admin.players.number'), `#${selection.player.id}`],
      [t('admin.players.ping'), `${selection.player.ping} ms`],
    ]
    : [[t('admin.players.number'), `#${selection.character.id}`]];

  return (
    <section aria-label={t('admin.players.sheet')} className="space-y-4">
      <p className="text-lg text-neon">{name}</p>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-dim">{label}</dt>
            <dd className="text-cyan">{value}</dd>
          </div>
        ))}
      </dl>
      {player && (
        <div className="flex flex-wrap gap-2">
          <Button tone="ghost" disabled={busy}
            onClick={() => void run({ action: 'unstuck', playerId: player.id }, false)}>
            {t('admin.unstuck')}
          </Button>
          <Button tone="ghost" disabled={busy || !character || player.self}
            onClick={() => character && void run({ action: 'teleportPlayer', playerId: player.id, characterId: character.id })}>
            {t('admin.teleportPlayer')}
          </Button>
          <Button disabled={busy || !character} onClick={() => gift(player)}>
            {t('admin.give')}
          </Button>
        </div>
      )}
      <form
        className="space-y-3 border-t border-line pt-4"
        // Kick and ban ask for a second click; Enter alone never sends them.
        onSubmit={(event) => event.preventDefault()}
      >
        <Field label={t('admin.kickReason')}>
          <TextInput value={reason} maxLength={160} onChange={(event) => setReason(event.target.value)} />
        </Field>
        <div className="flex flex-wrap gap-2">
          {player && (
            <ConfirmButton disabled={busy} onConfirm={kick}>{t('admin.kick')}</ConfirmButton>
          )}
          <ConfirmButton disabled={busy || accountId === undefined} onConfirm={() => updateBan(true)}>
            {t('admin.ban')}
          </ConfirmButton>
          <Button tone="ghost" disabled={busy || accountId === undefined} onClick={() => updateBan(false)}>
            {t('admin.unban')}
          </Button>
        </div>
      </form>
    </section>
  );
}
