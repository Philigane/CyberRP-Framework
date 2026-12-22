import { Sample } from './sample';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useT } from '../../hooks/use-t';
import { Button, Choices, Field, TextArea, TextInput } from '../ui';
import { Choice } from '../choice';
import { ArrowSelector, Slider, Toggle } from '../ui/native';
import { DataSamples, Feedback, Hud, Panels, People, Tags } from './samples';
import '@fontsource/rajdhani/latin-700.css';

const sections = [
  'palette',
  'type',
  'buttons',
  'tabs',
  'choices',
  'fields',
  'people',
  'feedback',
  'data',
  'badges',
  'hud',
  'panels',
];
const number = (index: number) => String(index + 1).padStart(2, '0');

export function UiShowcase({ onClose, shortcut = 123 }: { onClose(): void; shortcut?: number }) {
  const t = useT();
  const [active, setActive] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.defaultPrevented ||
        (e.key === 'Escape' && document.querySelector('.sc dialog[open]'))
      )
        return;
      if (
        e.key === 'Escape' ||
        (e.keyCode === shortcut &&
          (!(e.target instanceof HTMLElement && e.target.matches('input,textarea')) ||
            /^F\d+$/.test(e.key)))
      ) {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [shortcut, onClose]);

  const examples = [
    <Palette key="palette" />,
    <Typography key="typography" />,
    <Buttons key="buttons" />,
    <Tabs key="tabs" />,
    <Controls key="controls" />,
    <Fields key="fields" />,
    <People key="people" />,
    <Feedback key="feedback" />,
    <DataSamples key="datasamples" />,
    <Tags key="tags" />,
    <Hud key="hud" />,
    <Panels key="panels" />,
  ];
  return (
    <div className="sc">
      <div className="sc-surface" role="dialog" aria-modal="true" aria-label={t('showcase.title')}>
        <header>
          <div className="sc-brand">
            <i />
            {t('showcase.brand')}
          </div>
          <h1>{t('showcase.title')}</h1>
          <button className="sc-close" onClick={onClose}>
            <kbd>{t('showcase.esc')}</kbd> {t('showcase.close')}
          </button>
        </header>
        <nav aria-label={t('showcase.index')}>
          <div>
            {t('showcase.index')} <b>{sections.length}</b>
          </div>
          {sections.map((key, i) => (
            <button
              key={key}
              aria-current={i === active}
              onClick={() => scroll.current?.children[i]?.scrollIntoView({ block: 'start' })}
            >
              <small>{number(i)}</small>
              {t('showcase.' + key)}
            </button>
          ))}
          <i aria-hidden="true" />
        </nav>
        <div
          className="sc-content"
          ref={scroll}
          onScroll={(e) => {
            const el = e.currentTarget;
            const top = el.getBoundingClientRect().top;
            const last = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
            setActive(
              last
                ? sections.length - 1
                : Math.max(
                    0,
                    Array.from(el.children).filter((s) => s.getBoundingClientRect().top <= top + 32)
                      .length - 1,
                  ),
            );
          }}
        >
          {sections.map((key, i) => (
            <section key={key} id={'sc-' + key}>
              <h2>
                <small>{number(i)}</small>
                {t('showcase.' + key)}
              </h2>
              {examples[i]}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

const paletteTokens = ['red', 'line', 'yellow', 'cyan', 'void', 'panel', 'fg', 'dim'];

function Palette() {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [hex, setHex] = useState<string[]>([]);
  useLayoutEffect(() => {
    const css = getComputedStyle(ref.current!);
    setHex(
      paletteTokens.map((k) =>
        css
          .getPropertyValue('--sc-' + k)
          .trim()
          .toUpperCase(),
      ),
    );
  }, []);
  return (
    <div className="sc-palette" ref={ref}>
      {paletteTokens.map((k, i) => (
        <div key={k}>
          <i style={{ background: 'var(--sc-' + k + ')' }} />
          <b>{t('showcase.' + (k === 'line' ? 'lineToken' : k))}</b>
          <span>{hex[i]}</span>
        </div>
      ))}
    </div>
  );
}

function Typography() {
  const t = useT();
  return (
    <div className="sc-type">
      <div className="sc-poster">
        <Sample name="window">
          <strong>{t('showcase.city')}</strong>
        </Sample>
        <Sample name="section">
          <h3>{t('showcase.district')}</h3>
        </Sample>
        <Sample name="subtitle">
          <b>{t('showcase.line')}</b>
        </Sample>
      </div>
      <div className="sc-grid">
        {['body', 'label', 'muted', 'amount', 'caps', 'normalCase'].map((key, i) => (
          <Sample key={key} name={key}>
            <span className={'sc-' + key}>
              {t('showcase.' + ['infoText', 'alias', 'last', 'sum', 'line', 'line'][i])}
            </span>
          </Sample>
        ))}
      </div>
    </div>
  );
}

function Buttons() {
  const t = useT();
  return (
    <>
      <div className="sc-buttons">
        {(['primary', 'ghost', 'danger'] as const).map((tone, i) =>
          ['normal', 'hover', 'focus', 'disabled', 'busy'].map((state) => (
            <div key={tone + state}>
              <div className="sc-caption">
                {t('showcase.' + tone)} · {t('showcase.' + state)}
              </div>
              <Button
                tone={tone}
                className={'sc-' + state}
                disabled={state === 'disabled' || state === 'busy'}
                aria-busy={state === 'busy'}
              >
                {state === 'busy' && <i className="sc-spinner" />}
                {t('showcase.' + ['save', 'cancel', 'delete'][i])}
              </Button>
            </div>
          )),
        )}
      </div>
      <div className="sc-row">
        <Sample name="icon">
          <Button>＋ {t('showcase.add')}</Button>
        </Sample>
        <Sample name="iconOnly">
          <Button tone="ghost" aria-label={t('showcase.add')}>
            ＋
          </Button>
        </Sample>
      </div>
    </>
  );
}

function Tabs() {
  const t = useT();
  const [tab, set] = useState('members');
  return (
    <div className="sc-grid">
      {['horizontal', 'vertical'].map((dir) => (
        <Sample key={dir} name={dir}>
          <div className={'admin-tablist sc-' + dir} role="tablist">
            {['members', 'history', 'access'].map((key) => (
              <button
                key={key}
                role="tab"
                className="admin-tab"
                aria-selected={tab === key}
                onClick={() => set(key)}
              >
                {t('showcase.' + key)}
              </button>
            ))}
          </div>
        </Sample>
      ))}
    </div>
  );
}

function Check({ kind, initial, disabled }: { kind: string; initial: boolean; disabled: boolean }) {
  const t = useT();
  const [checked, change] = useState(initial);
  return (
    <label>
      <input
        type="checkbox"
        role={kind === 'switch' ? 'switch' : 'checkbox'}
        className={'sc-' + kind}
        disabled={disabled}
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
      {t('showcase.' + (disabled ? 'disabled' : checked ? 'on' : 'off'))}
    </label>
  );
}

function Controls() {
  const t = useT();
  const [value, set] = useState('mid');
  const [level, change] = useState(65);
  const [toggles, setToggles] = useState([false, true, false]);
  const [pick, setPick] = useState('both');
  const [amount, setAmount] = useState(0.35);
  const options = ['low', 'mid', 'high'].map((value) => ({ value, label: t('showcase.' + value) }));
  return (
    <div className="sc-grid">
      <Sample name="radio">
        <Choices<string> options={options} value={value} onChange={set} />
      </Sample>
      <Sample name="dropdown">
        <Choice hideLabel label={t('showcase.dropdown')} options={options} value={value} choose={set} />
      </Sample>
      {['check', 'switch'].map((key) => (
        <Sample name={key} key={key}>
          <div className="sc-row">
            {['on', 'off', 'disabled'].map((state, i) => (
              <Check key={state} kind={key} initial={i === 0} disabled={i === 2} />
            ))}
          </div>
        </Sample>
      ))}
      <Sample name="nativeToggle">
        <div className="sc-stack">
          {toggles.map((on, i) => (
            <Toggle
              key={i}
              value={on}
              disabled={i === 2}
              label={t('showcase.nativeToggle')}
              onChange={(next) => setToggles(toggles.map((x, j) => (j === i ? next : x)))}
            />
          ))}
        </div>
      </Sample>
      <Sample name="selector">
        <ArrowSelector<string>
          label={t('showcase.selector')}
          value={pick}
          onChange={setPick}
          options={['both', 'recommended', 'low', 'high'].map((key) => ({
            value: key,
            label: t('showcase.' + key),
          }))}
        />
      </Sample>
      <Sample name="nativeSlider">
        <Slider
          label={t('showcase.nativeSlider')}
          value={amount}
          onChange={setAmount}
          min={0}
          max={1}
          step={0.05}
        />
      </Sample>
      <Sample name="range">
        <label>
          <input
            type="range"
            min="0"
            max="100"
            value={level}
            onChange={(e) => change(+e.target.value)}
          />{' '}
          {level}%
        </label>
      </Sample>
    </div>
  );
}

function Fields() {
  const t = useT();
  const [query, set] = useState(t('showcase.district'));
  return (
    <div className="sc-grid">
      <Field label={t('showcase.text')}>
        <TextInput defaultValue={t('showcase.city')} />
      </Field>
      <Field label={t('showcase.number')}>
        <TextInput type="number" defaultValue={1250} />
      </Field>
      <Sample name="search">
        <div className="sc-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="10" cy="10" r="7" />
            <path d="M15 15l6 6" />
          </svg>
          <TextInput
            value={query}
            aria-label={t('showcase.search')}
            onChange={(e) => set(e.target.value)}
          />
          <button onClick={() => set('')} aria-label={t('showcase.clear')}>
            ×
          </button>
        </div>
      </Sample>
      <Field label={t('showcase.notes')}>
        <TextArea rows={2} defaultValue={t('showcase.infoText')} />
      </Field>
      <Field label={t('showcase.help')} hint={t('showcase.hint')}>
        <TextInput placeholder={t('showcase.alias')} />
      </Field>
      <Field label={t('showcase.error')} error={t('showcase.invalid')}>
        <TextInput invalid defaultValue={t('showcase.district')} />
      </Field>
      <Field label={t('showcase.disabled')}>
        <TextInput disabled defaultValue={t('showcase.city')} />
      </Field>
    </div>
  );
}
