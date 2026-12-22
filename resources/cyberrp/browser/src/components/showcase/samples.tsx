import { useState } from 'react';
import { useT } from '../../hooks/use-t';
import { Button, Panel } from '../ui';
import { ConfirmButton, StatusLine } from '../ui/feedback';
import { TitleFrame } from '../ui/native';
import { PersonPicker, type PersonOption } from '../ui/person-picker';
import { Sample } from './sample';

const names = ['p1', 'p2', 'p3', 'p4', 'p5'];
function Badge({ name }: { name: string }) {
  const t = useT();
  return <span className={'sc-badge sc-' + name}>{t('showcase.' + name)}</span>;
}

const people: PersonOption[] = [
  { kind: 'character', id: 401, name: 'Iris Vega', online: true },
  { kind: 'character', id: 402, name: 'Ren Sato', online: false },
  { kind: 'character', id: 403, name: 'Maya Cruz', online: true },
  { kind: 'character', id: 404, name: 'Leon Park', online: false },
  { kind: 'character', id: 405, name: 'Lina Reyes', online: true },
];

/** Local stand-in for a server search; module-level so its identity stays stable. */
const searchPeople = async (query: string) =>
  people.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));

export function People() {
  const t = useT();
  const [chosen, pick] = useState(people.slice(0, 2));
  return (
    <Sample name="find">
      <PersonPicker
        multiple
        label={t('showcase.find')}
        placeholder={t('showcase.search')}
        search={searchPeople}
        value={chosen}
        onChange={pick}
      />
    </Sample>
  );
}

export function Feedback() {
  const t = useT();
  const [modal, open] = useState(false);
  const [done, finish] = useState(false);
  function confirm() {
    open(false);
    finish(true);
  }
  return (
    <div className="sc-grid">
      <Sample name="error">
        <StatusLine status={{ kind: 'error', text: t('showcase.invalid') }} />
      </Sample>
      {(['success', 'info', 'warning'] as const).map((kind, i) => (
        <Sample key={kind} name={kind}>
          <StatusLine status={{ kind, text: t('showcase.' + ['saved', 'infoText', 'warn'][i]) }} />
        </Sample>
      ))}
      <Sample name="two">
        <ConfirmButton onConfirm={() => finish(true)} confirmLabel={t('showcase.confirm')}>
          {t('showcase.delete')}
        </ConfirmButton>
        {done && <StatusLine status={{ kind: 'success', text: t('showcase.saved') }} />}
      </Sample>
      <Sample name="modal">
        <Button onClick={() => open(true)}>{t('showcase.open')}</Button>
      </Sample>
      {modal && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={() => open(false)}
          aria-label={t('showcase.question')}
        >
          <h3>{t('showcase.question')}</h3>
          <div className="sc-row">
            <Button tone="ghost" onClick={() => open(false)}>
              {t('showcase.cancel')}
            </Button>
            <Button tone="danger" onClick={confirm}>
              {t('showcase.confirm')}
            </Button>
          </div>
        </dialog>
      )}
    </div>
  );
}

function Skyline({ index }: { index: number }) {
  return (
    <svg role="img" className="sc-city" viewBox="0 0 240 80" preserveAspectRatio="xMidYMid slice">
      <circle cx={60 + index * 55} cy="43" r="36" fill="currentColor" />
      {Array.from({ length: 18 }, (_, j) => {
        const h = 12 + ((j * 37 + index * 17) % 47);
        return (
          <g key={j} transform={'translate(' + j * 14 + ' ' + (80 - h) + ')'}>
            <path fill="var(--sc-panel)" d="M0 0h13v72H0zM3 0v-7h1v7z" />
            <path stroke="currentColor" strokeDasharray="2 3" d={'M3 4v' + h + ' M7 4v' + h / 2} />
          </g>
        );
      })}
      <path d="M0 76L240 50V80H0Z" fill="var(--sc-void)" />
      <path d="M0 76L240 50" stroke="currentColor" />
    </svg>
  );
}

export function DataSamples() {
  const t = useT();
  const [page, set] = useState(1);
  const [card, select] = useState(0);
  const [members, update] = useState(names.slice(0, 3));
  return (
    <>
      <div className="sc-grid">
        <Sample name="rows">
          {members.map((k) => (
            <div key={k} className="sc-member">
              {t('showcase.' + k)}
              <button onClick={() => update(members.filter((x) => x !== k))}>
                {t('showcase.remove')}
              </button>
            </div>
          ))}
          {members.length < 3 && (
            <button onClick={() => update(names.slice(0, 3))}>{t('showcase.reset')}</button>
          )}
        </Sample>
        <Sample name="table">
          <table>
            <thead>
              <tr>
                {['date', 'operation', 'amount'].map((k) => (
                  <th key={k}>{t('showcase.' + k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2].map((n) => (
                <tr key={n}>
                  <td>{27 - page * 3 - n}/06</td>
                  <td>{t(n % 2 ? 'showcase.transfer' : 'showcase.deposit')}</td>
                  <td>
                    {n % 2 ? '−' : '+'}
                    {t('showcase.sum')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Sample>
      </div>
      <Sample name="page">
        <div className="sc-row admin-catalog-pager">
          <button disabled={page === 1} onClick={() => set(page - 1)}>
            {t('showcase.prev')}
          </button>
          {[1, 2, 3].map((n) => (
            <button key={n} aria-current={page === n} onClick={() => set(n)}>
              {n}
            </button>
          ))}
          <button disabled={page === 3} onClick={() => set(page + 1)}>
            {t('showcase.next')}
          </button>
        </div>
      </Sample>
      <Sample name="cards">
        <div className="sc-cards">
          {['district', 'district2', 'district3'].map((key, i) => (
            <button key={key} className="admin-card" aria-pressed={i === card} onClick={() => select(i)}>
              <Skyline index={i} />
              {t('showcase.' + key)}
            </button>
          ))}
        </div>
      </Sample>
      <div className="sc-grid">
        <Sample name="none">
          <p className="sc-blank">{t('showcase.empty')}</p>
        </Sample>
        <Sample name="loading">
          <p className="sc-blank">
            <i className="sc-spinner" />
            {t('showcase.loading')}…
          </p>
        </Sample>
      </div>
    </>
  );
}
export function Tags() {
  const t = useT();
  return (
    <div className="sc-row">
      <Sample name="status">
        <div className="sc-row">
          {['online', 'duty', 'closed', 'dlc'].map((k) => (
            <Badge key={k} name={k} />
          ))}
        </div>
      </Sample>
      <Sample name="keys">
        <kbd>{t('showcase.f7')}</kbd> <kbd>{t('showcase.ctrl')}</kbd>
      </Sample>
      <Sample name="counter">
        <b className="sc-chip">12</b>
      </Sample>
    </div>
  );
}
export function Hud() {
  const t = useT();
  return (
    <div className="sc-grid">
      <Sample name="progress">
        <progress value={72} max={100} /> 72%
      </Sample>
      <Sample name="voice">
        <span className="sc-meter">
          {[1, 2, 3, 4].map((n) => (
            <i key={n} style={{ height: n * 6, opacity: n > 2 ? 0.2 : 1 }} />
          ))}
        </span>{' '}
        2/4
      </Sample>
      <Sample name="notifications">
        <StatusLine status={{ kind: 'success', text: t('showcase.saved') }} />
        <StatusLine status={{ kind: 'info', text: t('showcase.infoText') }} />
      </Sample>
      <Sample name="tip">
        <span className="sc-badge">?</span> <span role="tooltip">{t('showcase.tipText')}</span>
      </Sample>
    </div>
  );
}
export function Panels() {
  const t = useT();
  return (
    <div className="sc-grid">
      <Sample name="cut">
        <Panel className="p-5">{t('showcase.district')}</Panel>
      </Sample>
      <Sample name="small">
        <div className="cut-sm sc-box">{t('showcase.city')}</div>
      </Sample>
      <Sample name="accent">
        <div className="sc-box sc-accent">{t('showcase.line')}</div>
      </Sample>
      <Sample name="titleFrame">
        <TitleFrame title={t('showcase.settings')}>
          <small aria-hidden>
            PROTOCOL
            <br />
            4530-A44
          </small>
        </TitleFrame>
      </Sample>
      <Sample name="details">
        <details open className="sc-box">
          <summary>{t('showcase.district')}</summary>
          <p>{t('showcase.infoText')}</p>
        </details>
      </Sample>
    </div>
  );
}
