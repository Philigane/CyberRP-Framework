import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installMoney, machineFeed } from '../src/money';
import { createInk } from '../src/money/ink';
import { layout, type Element } from '../src/money/layout';
import type { MachineFeedItem, MachineView } from '../../shared/money';

type Hook = (...args: any[]) => any;

/** The game's structs, as `new mp.game.X()` gives them: fields only, the client types' names. */
class FakeVector2 { x = 0; y = 0; }
class FakeHDRColor { Red = 0; Green = 0; Blue = 0; Alpha = 0; }
class FakeInkMargin { left = 0; top = 0; right = 0; bottom = 0; }

/** A placement way a widget class ignores, as `<class>:margin`, `<class>:translation:numbers` or `<class>:translation:struct`. */
type Ignored = `${'text' | 'rect' | 'image'}:${'margin' | 'translation:numbers' | 'translation:struct'}`;

class FakeWidget {
  /** The ink class it stands for; placement ways listed in `ignored` do nothing on it. */
  kind: 'text' | 'rect' | 'image' = 'text';
  static ignored = new Set<Ignored>();
  private ignores = (way: 'margin' | 'translation:numbers' | 'translation:struct') => FakeWidget.ignored.has(`${this.kind}:${way}`);
  /** Lossy mode: like in game, size, position, tint and opacity set in the frame of creation are lost. */
  static lossy = false;
  /** First-box mode: like a reused widget in game, a widget keeps the first size and position it was given. */
  static firstOnly = false;
  born = Date.now();
  lost = () => FakeWidget.lossy && Date.now() === this.born;
  props: Record<string, unknown> = { visible: true, opacity: 1 };
  callbacks: string[] = [];
  /** Layout calls in order, to check that the box is set after the content. */
  calls: string[] = [];
  parent: FakeRoot | undefined;
  SetFitToContent(on: boolean) { this.calls.push(`SetFitToContent:${on}`); this.props.fit = on; }
  SetName() { /* reads back empty in game */ }
  GetName() { return ''; }
  SetFontFamily() {}
  SetStyle() { this.calls.push('SetStyle'); }
  BindProperty() { this.calls.push('BindProperty'); return true; }
  /** Objects given to setters that are not game structs (the game ignores them). */
  plain: string[] = [];
  /** A struct argument: a typed one is read, a plain object is recorded in `plain` and ignored. */
  private struct<T>(what: string, v: unknown, type: new () => T): T | undefined {
    if (v instanceof type) return v;
    this.plain.push(what);
    return undefined;
  }
  SetTintColor(r: unknown, g?: number, b?: number, a?: number) {
    this.calls.push(typeof r === 'object' ? 'SetTintColor:struct' : 'SetTintColor:numbers');
    let rgba: number[] | undefined = [r as number, g!, b!, a!];
    if (typeof r === 'object') {
      const c = this.struct('SetTintColor', r, FakeHDRColor);
      rgba = c && [c.Red, c.Green, c.Blue, c.Alpha];
    }
    if (rgba && !this.lost()) this.props.rgba = rgba;
  }
  Reparent(root: FakeRoot) { this.parent = root; root.children.push(this); }
  SetAnchor() { this.calls.push('SetAnchor'); }
  SetAnchorPoint(a: unknown, b?: number) {
    this.calls.push(typeof a === 'object' ? 'SetAnchorPoint:struct' : 'SetAnchorPoint:numbers');
    if (typeof a === 'object') this.struct('SetAnchorPoint', a, FakeVector2);
  }
  private locked = (key: 'size' | 'translation') => FakeWidget.firstOnly && this.props[key] !== undefined;
  /** Width and height set one at a time keep the first box too (first-box mode) once both were set. */
  private boxed = false;
  SetSize(w: number, h: number) {
    this.calls.push('SetSize');
    if (!this.lost() && !this.locked('size')) this.props.size = [w, h];
  }
  SetWidth(w: number) {
    this.calls.push('SetWidth');
    if (this.lost() || (FakeWidget.firstOnly && this.boxed)) return;
    const [, h] = (this.props.size as number[] | undefined) ?? [0, 0];
    this.props.size = [w, h];
  }
  SetHeight(h: number) {
    this.calls.push('SetHeight');
    if (this.lost() || (FakeWidget.firstOnly && this.boxed)) return;
    const [w] = (this.props.size as number[] | undefined) ?? [0, 0];
    this.props.size = [w, h];
    this.boxed = true;
  }
  /** The translation, kept apart in `props.offset`; ignored on a class that ignores the way it is given. */
  SetTranslation(a: unknown, b?: number) {
    const typed = typeof a === 'object';
    this.calls.push(typed ? 'SetTranslation:struct' : 'SetTranslation:numbers');
    let at: number[] | undefined = [a as number, b!];
    if (typed) {
      const v = this.struct('SetTranslation', a, FakeVector2);
      at = v && [v.x, v.y];
    }
    if (at && !this.lost() && !this.ignores(typed ? 'translation:struct' : 'translation:numbers')) this.props.offset = at;
  }
  /** Position is the margin; the tests read it as `props.translation` = [left, top]. */
  SetMargin(a: unknown, t?: number, r?: number, bt?: number) {
    this.calls.push(typeof a === 'object' ? 'SetMargin:struct' : 'SetMargin:numbers');
    let at: number[] | undefined = [a as number, t!];
    if (typeof a === 'object') {
      const m = this.struct('SetMargin', a, FakeInkMargin);
      at = m && [m.left, m.top];
    }
    if (at && !this.lost() && !this.locked('translation') && !this.ignores('margin')) this.props.translation = at;
  }
  GetMargin() { const [left, top] = this.props.translation as number[]; return { left, top, right: 0, bottom: 0 }; }
  GetTranslation() { const [x, y] = (this.props.offset as number[] | undefined) ?? [0, 0]; return { x, y }; }
  /** Where the widget is drawn: margin + translation. */
  at() { const [l, t] = (this.props.translation as number[] | undefined) ?? [0, 0]; const [x, y] = (this.props.offset as number[] | undefined) ?? [0, 0]; return [l + x, t + y]; }
  GetSize() { const [X, Y] = this.props.size as number[]; return { X, Y }; }
  SetFontSize(n: number) { this.calls.push('SetFontSize'); this.props.fontSize = n; }
  SetHorizontalAlignment() { this.calls.push('SetHorizontalAlignment'); }
  SetVerticalAlignment() {}
  SetText(t: string) { this.calls.push('SetText'); this.props.text = t; }
  GetText() { return String(this.props.text ?? ''); }
  SetVisible(v: boolean) { this.props.visible = v; }
  IsVisible() { return this.props.visible as boolean; }
  SetOpacity(o: number) { if (!this.lost()) this.props.opacity = o; }
  SetInteractive(on: boolean) { this.props.interactive = on; }
  RegisterToCallback(event: string) { this.callbacks.push(event); }
}
class FakeRect extends FakeWidget { override kind = 'rect' as const; }
class FakeImage extends FakeWidget { override kind = 'image' as const; }
class FakeRoot {
  children: FakeWidget[] = [];
  /** Set to make the child count unreadable, as it can be in game. */
  countBroken = false;
  GetSize() { return { x: 1000, y: 555 }; }
  GetNumChildren() { return this.countBroken ? NaN : this.children.length; }
  RemoveChild(w: FakeWidget) { this.children = this.children.filter(c => c !== w); }
  GetWidgetByIndex(i: number) { return this.children[i] ?? null; }
}

function fakeMp(position = { x: 10, y: 20, z: 5 }) {
  const observers = new Map<string, Hook>();
  const overrides = new Map<string, Hook>();
  const stop: Hook[] = [];
  const commands = new Map<string, Hook>();
  const mp: any = {
    game: {
      onInit: (cb: Hook) => cb(),
      observeAfter: (cls: string, m: string, cb: Hook) => observers.set(`${cls}.${m}`, cb),
      observeBefore: (cls: string, m: string, cb: Hook) => observers.set(`${cls}.${m}:before`, cb),
      override: (cls: string, m: string, cb: Hook) => overrides.set(`${cls}.${m}`, cb),
      inkTextWidget: FakeWidget,
      inkRectangleWidget: FakeRect,
      Vector2: FakeVector2,
      HDRColor: FakeHDRColor,
      inkMargin: FakeInkMargin,
      redResourceReferenceScriptToken: { FromName: (s: string) => s },
      GetPlayer: () => ({ GetWorldPosition: () => position }),
    },
    events: { on: (name: string, cb: Hook) => { if (name === 'resourceStop') stop.push(cb); } },
    commands: { add: (name: string, cb: Hook) => commands.set(name, cb) },
  };
  const native = new FakeWidget();
  const root = new FakeRoot();
  root.children.push(native);
  const controller = { GetRootCompoundWidget: () => root, GetRootWidget: () => root };
  const object = {
    GetEntityID: () => ({ hash: '42' }),
    GetWorldPosition: () => ({ x: position.x + 0.3, y: position.y, z: position.z }),
    GetGameController: () => controller,
  };
  const attach = () => observers.get('DropPoint.OnGameAttached')!(object);
  const release = (target: unknown, click = true) =>
    overrides.get('DeviceInkGameControllerBase.OnButtonRelease')!(controller, {
      GetTarget: () => target, GetCurrentTarget: () => target, IsAction: (a: string) => click && a === 'click',
    }, vi.fn(() => false));
  return { mp, root, native, attach, release, overrides, observers, commands, stop: () => stop.forEach(cb => { cb(); }) };
}

const item = (view: MachineView, mine = true): MachineFeedItem => ({
  id: 'drop_point:43', x: 10, y: 20, z: 5, yaw: 0, source: 'drop_point', model: 'drop_point.ent', view, mine,
});
/** One maintenance pass of installMoney (every 30 frames of 16 ms). */
const maintenance = () => vi.advanceTimersByTime(16 * 30);
const ours = (root: FakeRoot, text: string) => root.children.find(w => w.props.text === text && w.props.visible)!;
/** Every labelled element of `view` has a shown widget with its text at its box. */
function drawnAt(root: FakeRoot, view: MachineView) {
  const labelled = layout(view, { x: 1000, y: 555 }).filter(e => e.text && (e.kind === 'text' || e.kind === 'button'));
  expect(labelled.length).toBeGreaterThan(5);
  for (const e of labelled) {
    const boxes = root.children.filter(w => w.props.visible && w.props.text === e.text)
      .map(w => JSON.stringify([w.props.translation, w.props.size]));
    expect(boxes, e.text).toContain(JSON.stringify([[e.x, e.y], [e.w, e.h]]));
  }
}
const accountsView: MachineView = { screen: 'accounts', role: 'counter', greeting: 'Bonjour, V', tab: 'personal', first: 0, more: false,
  rows: [{ number: 'MB-2659-0555', label: null, balance: 1980, canClose: false }] };
const historyView = (first: number): MachineView => ({ screen: 'history', role: 'counter', number: 'MB-2659-0555', balance: 1980, first,
  more: true, rows: [1, 2, 3, 4].map(i => ({ at: `0${i + first}/12`, text: `Retrait ${i + first}`, amount: -(i + first) })) });

describe('money machine clicks', () => {
  beforeEach(() => {
    // Hooks are installed once per JS realm: each test gets a fresh realm state.
    delete (globalThis as any).__cyberrpMoney;
    delete (globalThis as any).__cyberrpMoneyObjects;
    FakeWidget.lossy = false;
    FakeWidget.firstOnly = false;
    FakeWidget.ignored = new Set();
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
  });
  afterEach(() => { machineFeed.receive([]); vi.useRealTimers(); });

  it('draws the view on the bound drop point and hides the native screen', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    expect(w.native.props.visible).toBe(false);
    const start = ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER");
    expect(start.props.interactive).toBe(true);
    expect(start.callbacks).toEqual(['OnRelease', 'OnHoverOver', 'OnHoverOut']);
    // Machine gone from the feed: native screen back, ours hidden.
    machineFeed.receive([]);
    expect(w.native.props.visible).toBe(true);
    expect(start.props.visible).toBe(false);
    money.stop();
  });

  it('sends one press for a double event within 150 ms, with increasing seq', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    w.attach();
    const start = ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER");
    expect(w.release(start)).toBe(true);
    vi.advanceTimersByTime(100);
    w.release(start);
    expect(press).toHaveBeenCalledTimes(1);
    expect(press.mock.calls[0]![0]).toMatchObject({ machineId: 'drop_point:43', button: 'start' });
    const first = (press.mock.calls[0]![0] as { seq: number }).seq;
    expect(first).toBeGreaterThanOrEqual(1_000_000);
    vi.advanceTimersByTime(200);
    w.release(start);
    expect(press).toHaveBeenCalledTimes(2);
    expect((press.mock.calls[1]![0] as { seq: number }).seq).toBeGreaterThan(first);
    money.stop();
  });

  it('ignores an event that is not a click, and passes foreign widgets to the game', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    w.release(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER"), false);
    expect(press).not.toHaveBeenCalled();
    expect(w.release(w.native)).toBe(false);
    expect(press).not.toHaveBeenCalled();
    money.stop();
  });

  it('identifies a button by its text and position when the event wraps the widget anew', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'accounts', role: 'atm', greeting: 'Bonjour', tab: null, first: 0, more: false,
      rows: [1, 2].map(i => ({ number: `MB-0000-000${i}`, label: null, balance: i, canClose: false })) })]);
    const second = w.root.children.filter(c => c.props.visible && c.props.interactive && c.props.text === 'DÉPOSER')[1]!;
    const copy = Object.assign(new FakeWidget(), { props: { ...second.props } });
    w.release(copy);
    expect(press).toHaveBeenCalledWith(expect.objectContaining({ button: 'row:1:deposit' }));
    money.stop();
  });

  it('does not send presses on a screen another player is using', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'amount', role: 'atm', op: 'withdraw', number: 'MB-1', balance: 1, cash: 1, digits: '' }, false)]);
    w.release(ours(w.root, '1'));
    expect(press).not.toHaveBeenCalled();
    money.stop();
  });

  it('sends validate on a withdrawal someone else is using, never on their deposit', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'amount', role: 'atm', op: 'withdraw', number: 'MB-1', balance: 1, cash: 1, digits: '5' }, false)]);
    w.release(ours(w.root, 'RETOUR'));
    expect(press).not.toHaveBeenCalled();
    w.release(ours(w.root, 'VALIDER'));
    expect(press).toHaveBeenCalledTimes(1);
    expect(press.mock.calls[0]![0]).toMatchObject({ machineId: 'drop_point:43', button: 'validate' });
    vi.advanceTimersByTime(200);
    machineFeed.receive([item({ screen: 'amount', role: 'atm', op: 'deposit', number: 'MB-1', balance: 1, cash: 1, digits: '5' }, false)]);
    w.release(ours(w.root, 'VALIDER'));
    expect(press).toHaveBeenCalledTimes(1);
    money.stop();
  });

  it('logs each attached object, a machine with no object near it, and an object without a screen', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    const lines = () => log.mock.calls.map(c => String(c[0]));
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    expect(lines().some(l => l.includes('no object for drop_point:43 at 10.0,20.0,5.0 (nearest none)'))).toBe(true);
    const far = { GetEntityID: () => ({ hash: '7' }), GetWorldPosition: () => ({ x: 13, y: 24, z: 5 }), GetGameController: () => null };
    w.observers.get('DropPoint.OnGameAttached')!(far);
    expect(lines().some(l => l.includes('object attached 7 at 13.0,24.0,5.0'))).toBe(true);
    vi.advanceTimersByTime(10_000);
    maintenance();
    expect(lines().some(l => l.includes('no object for drop_point:43 at 10.0,20.0,5.0 (nearest 5.0 m)'))).toBe(true);
    const near = { GetEntityID: () => ({ hash: '8' }), GetWorldPosition: () => ({ x: 10, y: 20, z: 5 }), GetGameController: () => null };
    w.observers.get('DropPoint.OnGameAttached')!(near);
    expect(lines().some(l => l.includes('no screen for drop_point:43 (controller missing)'))).toBe(true);
    money.stop();
  });

  it('never throws into the game when a callback fails', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: () => { throw new Error('rpc down'); } });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    expect(() => w.release(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER"))).not.toThrow();
    expect(log).toHaveBeenCalled();
    money.stop();
  });

  it('hooks only OnGameAttached of each machine class, never OnDetach (self is already invalid there)', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    expect([...w.observers.keys()]).toEqual(['DropPoint.OnGameAttached', 'Computer.OnGameAttached']);
    money.stop();
  });

  it('absorbs a child the device appends after attach: hidden while ours, restored as it was, no rebuild', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const late = new FakeWidget();
    w.root.children.push(late);
    const count = w.root.children.length;
    maintenance();
    expect(late.props.visible).toBe(false);
    expect(w.root.children.length).toBe(count);
    machineFeed.receive([]);
    expect(late.props.visible).toBe(true);
    expect(w.native.props.visible).toBe(true);
    money.stop();
  });

  it('an unreadable child count does not rebuild the screen', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const before = [...w.root.children];
    w.root.countBroken = true;
    maintenance(); maintenance(); maintenance();
    expect(w.root.children).toEqual(before);
    expect(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER")).toBeDefined();
    money.stop();
  });

  it('a rebuild on the same root gives the game its children back as they were and removes our old widgets', () => {
    const w = fakeMp();
    const hiddenNative = new FakeWidget();
    hiddenNative.props.visible = false;
    const extra = new FakeWidget();
    w.root.children.push(hiddenNative, extra);
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const oldPool = w.root.children.slice(3);
    expect(oldPool.length).toBeGreaterThan(0);
    // The game drops one of its children: the screen counts as rebuilt.
    w.root.children = w.root.children.filter(c => c !== extra);
    maintenance();
    for (const old of oldPool) expect(w.root.children).not.toContain(old);
    expect(w.root.children.slice(0, 2)).toEqual([w.native, hiddenNative]);
    expect(w.root.children.length).toBe(2 + oldPool.length);
    expect(w.native.props.visible).toBe(false);
    expect(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER")).toBeDefined();
    // Recorded from the original state: the visible native comes back, the hidden one stays hidden.
    machineFeed.receive([]);
    expect(w.native.props.visible).toBe(true);
    expect(hiddenNative.props.visible).toBe(false);
    money.stop();
  });

  it('sets content, alignment and fit before the box, on a fresh widget as on a reused one', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    const ordered = (widget: FakeWidget) => {
      const c = widget.calls;
      const content = Math.max(c.lastIndexOf('SetText'), c.lastIndexOf('SetFontSize'), c.lastIndexOf('SetHorizontalAlignment'));
      expect(c.indexOf('SetFitToContent:false')).toBeGreaterThanOrEqual(0);
      expect(c.indexOf('SetFitToContent:false')).toBeLessThan(content);
      expect(content).toBeLessThan(c.lastIndexOf('SetWidth'));
      expect(content).toBeLessThan(c.lastIndexOf('SetHeight'));
      expect(content).toBeLessThan(c.lastIndexOf('SetMargin:struct'));
      expect(widget.props.fit).toBe(false);
    };
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const texts = () => w.root.children.filter(c => c !== w.native && c.props.visible && String(c.props.text ?? '') !== '');
    for (const t of texts()) ordered(t);
    for (const c of w.root.children) c.calls = [];
    machineFeed.receive([item({ screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 1_002_000 })]);
    expect(texts().length).toBeGreaterThan(0);
    for (const t of texts()) ordered(t);
    money.stop();
  });

  it('a click anywhere on the idle screen presses start, even on a re-wrapped zone', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const zone = w.root.children.find(c => c.props.interactive && c.props.visible && !c.props.text
      && JSON.stringify(c.props.size) === '[1000,555]')!;
    expect(zone).toBeDefined();
    // The texts on it do not take the click away.
    expect(ours(w.root, 'MARMUR BANK').props.interactive).toBe(false);
    w.release(zone);
    expect(press).toHaveBeenLastCalledWith(expect.objectContaining({ button: 'start' }));
    vi.advanceTimersByTime(200);
    w.release(Object.assign(new FakeWidget(), { props: { ...zone.props } }));
    expect(press).toHaveBeenCalledTimes(2);
    money.stop();
  });

  it('a click on an idle terminal nobody uses presses start (lot 6)', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'terminal', role: 'org', terminal: { kind: 'idle', title: 'NCPD', start: 'Touchez' } }, false)]);
    // the viewer's own start text (lot 11h), not the one the server sent
    w.release(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER"));
    expect(press).toHaveBeenLastCalledWith(expect.objectContaining({ button: 'start' }));
    money.stop();
  });

  it('a terminal someone else uses takes no press', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item({ screen: 'terminal', role: 'org', terminal: {
      kind: 'list', title: 'NCPD', heading: 'Membres', tabs: [], rows: [], first: 0, more: false, empty: 'Rien' } }, false)]);
    expect(ours(w.root, 'QUITTER')).toBeDefined();
    w.release(ours(w.root, 'QUITTER'));
    expect(press).not.toHaveBeenCalled();
    money.stop();
  });

  it('logs attach, render, press and unmatched clicks', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn(async () => {}) });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    w.release(ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER"));
    w.release(Object.assign(new FakeWidget(), { props: { text: 'NATIVE', translation: [5, 5] } }));
    const lines = log.mock.calls.map(c => String(c[0]));
    for (const part of ['screen attached drop_point:43', 'render drop_point:43 idle', 'press drop_point:43 start', 'click not matched']) {
      expect(lines.some(l => l.includes(part)), part).toBe(true);
    }
    money.stop();
  });

  it('registers no rpmoney command: the diagnostics are gone', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    expect(w.commands.has('rpmoney')).toBe(false);
    money.stop();
  });

  it('every render draws on fresh widgets and takes the previous ones off the root, with no leak', () => {
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    // Nothing is created before the first render.
    expect(w.root.children).toEqual([w.native]);
    machineFeed.receive([item(accountsView)]);
    const first = w.root.children.slice(1);
    const perso = ours(w.root, 'PERSO');
    machineFeed.receive([item(historyView(0))]);
    for (const old of first) {
      expect(w.root.children).not.toContain(old);
      expect(old.props.visible).toBe(false);
      expect(old.props.interactive).toBe(false);
    }
    expect(w.root.children[0]).toBe(w.native);
    expect(w.root.children.slice(1).every(c => c.props.visible)).toBe(true);
    machineFeed.receive([item(accountsView)]);
    expect(ours(w.root, 'PERSO')).not.toBe(perso);
    expect(w.root.children).toHaveLength(1 + first.length);
    // Many renders later, the root holds exactly one screen's widgets.
    for (let i = 0; i < 20; i++) machineFeed.receive([item(i % 2 ? accountsView : historyView(i))]);
    machineFeed.receive([item(accountsView)]);
    expect(w.root.children).toHaveLength(1 + first.length);
    maintenance(); vi.advanceTimersByTime(1100);
    expect(w.root.children).toHaveLength(1 + first.length);
    money.stop();
  });

  it('a widget that keeps its first box: History then Back, and History down, end up right', () => {
    FakeWidget.firstOnly = true;
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    w.attach();
    machineFeed.receive([item(accountsView)]);
    machineFeed.receive([item(historyView(0))]);
    drawnAt(w.root, historyView(0));
    machineFeed.receive([item(accountsView)]);
    drawnAt(w.root, accountsView);
    expect(ours(w.root, 'PERSO').props.translation).toEqual([38, 78]);
    expect(ours(w.root, 'PERSO').props.size).toEqual([170, 44]);
    expect(ours(w.root, 'MB-2659-0555').props.translation).toEqual([55, 130]);
    expect(ours(w.root, 'QUITTER').props.translation).toEqual([38, 465]);
    machineFeed.receive([item(historyView(0))]);
    machineFeed.receive([item(historyView(1))]);
    drawnAt(w.root, historyView(1));
    vi.advanceTimersByTime(1100);
    maintenance(); maintenance();
    drawnAt(w.root, historyView(1));
    expect(log.mock.calls.map(c => String(c[0])).filter(l => l.includes('screen health'))).toEqual([]);
    money.stop();
  });

  it('native children keep their recorded state across renders, even one the device appends among ours', () => {
    const w = fakeMp();
    const hiddenNative = new FakeWidget();
    hiddenNative.props.visible = false;
    w.root.children.push(hiddenNative);
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    w.attach();
    machineFeed.receive([item(accountsView)]);
    // The device appends a child after ours: our widgets before it leave the root on the next render.
    const late = new FakeWidget();
    w.root.children.push(late);
    maintenance();
    expect(late.props.visible).toBe(false);
    for (let i = 0; i < 4; i++) {
      machineFeed.receive([item(i % 2 ? accountsView : historyView(i))]);
      maintenance();
      expect(late.props.visible).toBe(false);
      expect(w.native.props.visible).toBe(false);
      // Ours are all shown: none was taken for a native child and hidden.
      const mine = w.root.children.filter(c => c !== w.native && c !== hiddenNative && c !== late);
      expect(mine.every(c => c.props.visible)).toBe(true);
    }
    // No rebuild meanwhile.
    expect(log.mock.calls.map(c => String(c[0])).filter(l => l.includes('screen attached'))).toHaveLength(1);
    machineFeed.receive([]);
    expect(w.native.props.visible).toBe(true);
    expect(hiddenNative.props.visible).toBe(false);
    expect(late.props.visible).toBe(true);
    expect(w.root.children).toEqual([w.native, hiddenNative, late]);
    money.stop();
  });

  it('clicks map to the widgets of the current render only', () => {
    const w = fakeMp();
    const press = vi.fn(async () => {});
    const money = installMoney(w.mp, vi.fn(), { press });
    w.attach();
    machineFeed.receive([item(accountsView)]);
    const history = w.root.children.find(c => c.props.visible && c.props.interactive && c.props.text === 'H')!;
    const quit = ours(w.root, 'QUITTER');
    machineFeed.receive([item(historyView(0))]);
    // An old widget is not ours anymore: its event goes back to the game.
    expect(w.release(history)).toBe(false);
    expect(press).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    const back = ours(w.root, 'RETOUR');
    expect(back).not.toBe(quit);
    w.release(back);
    expect(press).toHaveBeenLastCalledWith(expect.objectContaining({ button: 'back' }));
    money.stop();
  });

  it('applies the placement again on the next frame and later, so a fresh widget ends up in place', () => {
    FakeWidget.lossy = true;
    const w = fakeMp();
    const money = installMoney(w.mp, vi.fn(), { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const start = ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER");
    expect(start.props.translation).toBeUndefined();
    vi.advanceTimersByTime(16);
    expect(start.props.translation).toEqual([190, 335]);
    expect(start.props.size).toEqual([620, 72]);
    expect(start.props.rgba).toEqual([0.373, 0.953, 1, 1]);
    // Something moves it in game meanwhile: the 250 ms pass puts it back.
    start.props.translation = [0, 0];
    vi.advanceTimersByTime(250);
    expect(start.props.translation).toEqual([190, 335]);
    money.stop();
  });

  it('health check: a moved widget is put back by its strategy; one nothing places walks them once, then is logged', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    const lines = () => log.mock.calls.map(c => String(c[0]));
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    vi.advanceTimersByTime(1300);
    const start = ours(w.root, "TOUCHEZ L'ÉCRAN POUR COMMENCER");
    expect(start.props.translation).toEqual([190, 335]);
    expect(lines()).toContain('CyberRP: [money] placement for text: P1');
    // Something moves it: the maintenance re-check puts it back with the same strategy, creating nothing.
    const count = w.root.children.length;
    start.props.translation = [5, 5];
    maintenance();
    expect(start.props.translation).toEqual([190, 335]);
    expect(lines().some(l => l.includes('screen health'))).toBe(false);
    expect(start.calls.filter(k => k.startsWith('SetTranslation'))).toEqual([]);
    // Now nothing moves it anymore: it walks P2, P3, P4 once, then is logged and left; no more tries.
    const stuck = vi.spyOn(start, 'SetMargin').mockImplementation(() => {});
    const translate = vi.spyOn(start, 'SetTranslation').mockImplementation(() => {});
    start.props.translation = [5, 5];
    for (let i = 0; i < 6; i++) maintenance();
    const tries = stuck.mock.calls.length + translate.mock.calls.length;
    expect(tries).toBeLessThanOrEqual(5);
    expect(lines().filter(l => l.includes('text unplaceable'))).toHaveLength(1);
    expect(lines().some(l => l.includes('screen health drop_point:43 on maintenance: 1 misplaced')
      && l.includes(`"TOUCHEZ L'ÉCRAN POUR COMMENCER" at 5,5 not 190,335`))).toBe(true);
    for (let i = 0; i < 6; i++) maintenance();
    expect(stuck.mock.calls.length + translate.mock.calls.length).toBe(tries);
    expect(w.root.children.length).toBe(count);
    money.stop();
  });

  it('health check: the moving scan line and a healthy screen report nothing', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 1_002_000 })]);
    vi.advanceTimersByTime(3000);
    maintenance(); maintenance();
    expect(log.mock.calls.map(c => String(c[0])).filter(l => l.includes('screen health'))).toEqual([]);
    money.stop();
  });

  it('never styles nor binds a widget: colours come from SetTintColor, cyan frames, dark panel', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    w.attach();
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    machineFeed.receive([item(accountsView)]);
    const mine = w.root.children.filter(c => c !== w.native);
    expect(mine.length).toBeGreaterThan(20);
    for (const c of mine) expect(c.calls.filter(k => k === 'SetStyle' || k === 'BindProperty')).toEqual([]);
    const shown = mine.filter(c => c.props.visible);
    expect(shown.every(c => Array.isArray(c.props.rgba))).toBe(true);
    machineFeed.receive([item({ screen: 'idle', role: 'atm' })]);
    const rects = w.root.children.filter(c => c !== w.native && c.props.visible && c.props.text === undefined);
    const zone = rects.find(c => JSON.stringify(c.props.size) === '[1000,555]')!;
    expect(zone.props.rgba).toEqual([0.027, 0.078, 0.09, 1]);
    const side = rects.find(c => JSON.stringify(c.props.size) !== '[1000,555]')!;
    expect(side.props.rgba).toEqual([0.373, 0.953, 1, 1]);
    expect(log.mock.calls.some(c => String(c[0]).includes('style tint refused'))).toBe(false);
    money.stop();
  });

  it('look() tints by tone with SetTintColor: normal and dim cyan (dim by opacity), ok green, error red', () => {
    const w = fakeMp();
    const ink = createInk(w.mp, vi.fn(), { press: vi.fn(), distance: () => 0 });
    const s = ink.attach('drop_point:43', { GetGameController: () => ({ GetRootCompoundWidget: () => w.root }) })!;
    const el = (text: string, tone: Element['tone']): Element => ({ kind: 'text', text, x: 0, y: 0, w: 10, h: 10, fontSize: 20, tone });
    ink.render(s, [el('n', 'normal'), el('d', 'dim'), el('o', 'ok'), el('e', 'error'), el('u', undefined)]);
    const by = (t: string) => w.root.children.find(c => c.props.text === t)!;
    expect(by('n').props.rgba).toEqual([0.373, 0.953, 1, 1]);
    expect(by('u').props.rgba).toEqual([0.373, 0.953, 1, 1]);
    expect(by('d').props.rgba).toEqual([0.373, 0.953, 1, 1]);
    expect(by('d').props.opacity).toBe(0.55);
    expect(by('n').props.opacity).toBe(1);
    expect(by('o').props.rgba).toEqual([0.49, 1, 0.604, 1]);
    expect(by('e').props.rgba).toEqual([1, 0.365, 0.451, 1]);
    for (const t of ['n', 'd', 'o', 'e', 'u']) expect(by(t).calls).not.toContain('SetStyle');
  });

  it('places with SetWidth + SetHeight and typed game structs only: no plain object, no number overload', () => {
    const w = fakeMp();
    const log = vi.fn();
    const money = installMoney(w.mp, log, { press: vi.fn() });
    w.attach();
    for (const view of [{ screen: 'idle', role: 'atm' } as MachineView, accountsView, historyView(0)]) {
      machineFeed.receive([item(view)]);
      vi.advanceTimersByTime(300);
    }
    drawnAt(w.root, historyView(0));
    machineFeed.receive([item({ screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 1_002_000 })]);
    vi.advanceTimersByTime(1500);
    const mine = w.root.children.filter(c => c !== w.native);
    expect(mine.length).toBeGreaterThan(10);
    for (const c of mine) {
      expect(c.plain).toEqual([]);
      expect(c.calls.filter(k => k === 'SetSize' || k.endsWith(':numbers'))).toEqual([]);
      expect(c.calls.filter(k => k.startsWith('SetTranslation'))).toEqual([]);
      for (const k of ['SetWidth', 'SetHeight', 'SetMargin:struct', 'SetTintColor:struct', 'SetAnchorPoint:struct']) expect(c.calls).toContain(k);
    }
    // The scan line moves by a typed inkMargin too.
    const bar = mine.find(c => c.props.visible && c.calls.filter(k => k === 'SetMargin:struct').length > 3)!;
    expect(bar).toBeDefined();
    const lines = log.mock.calls.map(c => String(c[0]));
    expect(lines.filter(l => l.includes('ink structs:'))).toEqual(['CyberRP: [money] ink structs: Vector2{x,y} HDRColor{Red,Green,Blue,Alpha} inkMargin{left,top,right,bottom}']);
    expect(lines.some(l => l.includes('number overload used'))).toBe(false);
    money.stop();
  });

  it('falls back to the number overload per call when a struct is missing or the typed call throws, logged once', () => {
    const w = fakeMp();
    delete w.mp.game.HDRColor;
    const log = vi.fn();
    const ink = createInk(w.mp, log, { press: vi.fn(), distance: () => 0 });
    const s = ink.attach('drop_point:43', { GetGameController: () => ({ GetRootCompoundWidget: () => w.root }) })!;
    const refuse = vi.spyOn(FakeWidget.prototype, 'SetMargin').mockImplementation(function (this: FakeWidget, a: unknown, b?: number) {
      if (typeof a === 'object') throw new Error('typed refused');
      this.calls.push('SetMargin:numbers');
      this.props.translation = [a as number, b!];
    });
    const el = (text: string, x: number): Element => ({ kind: 'text', text, x, y: 7, w: 10, h: 12, fontSize: 20, tone: 'ok' });
    ink.render(s, [el('a', 3), el('b', 5)]);
    refuse.mockRestore();
    const by = (t: string) => w.root.children.find(c => c.props.text === t)!;
    expect(by('a').props.translation).toEqual([3, 7]);
    expect(by('b').props.translation).toEqual([5, 7]);
    expect(by('b').props.size).toEqual([10, 12]);
    expect(by('b').props.rgba).toEqual([0.49, 1, 0.604, 1]);
    expect(by('b').calls).toContain('SetTintColor:numbers');
    expect(by('b').calls).toContain('SetAnchorPoint:struct');
    const lines = log.mock.calls.map(c => String(c[0]));
    expect(lines).toContain('CyberRP: [money] ink structs: Vector2{x,y} HDRColor missing inkMargin{left,top,right,bottom}');
    expect(lines.filter(l => l.includes('ink typed margin refused, number overload used'))).toHaveLength(1);
    expect(lines.filter(l => l.includes('ink typed tint colour unavailable (no game struct), number overload used'))).toHaveLength(1);
  });

  describe('placement strategies (task 21)', () => {
    const shown = (root: FakeRoot) => root.children.filter(c => c.props.visible);
    /** Every rectangle of the current render is at its box (margin + translation), the texts at theirs by margin. */
    function rectsAt(root: FakeRoot, view: MachineView, kinds: string[] = ['rect']) {
      const boxes = layout(view, { x: 1000, y: 555 }).filter(e => e.kind === 'box' || e.kind === 'bar' || e.kind === 'button');
      const rects = shown(root).filter(c => kinds.includes(c.kind));
      expect(rects.length).toBeGreaterThan(3);
      const at = new Set(rects.map(r => JSON.stringify(r.at())));
      for (const e of boxes) expect(at.has(JSON.stringify([e.x, e.y])), `${e.kind} ${e.x},${e.y}`).toBe(true);
    }

    it('rectangles that ignore the margin end placed by P3, learned for the next render and the scan line', () => {
      FakeWidget.ignored = new Set(['rect:margin']);
      const w = fakeMp();
      const log = vi.fn();
      const money = installMoney(w.mp, log, { press: vi.fn() });
      const lines = () => log.mock.calls.map(c => String(c[0]));
      w.attach();
      machineFeed.receive([item(accountsView)]);
      vi.advanceTimersByTime(300);
      rectsAt(w.root, accountsView);
      drawnAt(w.root, accountsView);
      expect(lines().filter(l => l.includes('placement for'))).toEqual([
        'CyberRP: [money] placement for text: P1', 'CyberRP: [money] placement for rect: P3',
      ]);
      // The next render: its rectangles start with P3, never the margin; its texts with P1.
      machineFeed.receive([item(historyView(0))]);
      vi.advanceTimersByTime(300);
      const rects = shown(w.root).filter(c => c.kind === 'rect');
      for (const r of rects) {
        expect(r.calls.filter(k => k.startsWith('SetMargin'))).toEqual([]);
        expect(r.calls).toContain('SetTranslation:numbers');
      }
      rectsAt(w.root, historyView(0));
      drawnAt(w.root, historyView(0));
      // The scan line sweeps by translation.
      machineFeed.receive([item({ screen: 'scan', role: 'atm', name: 'Jackie Welles', endsAt: 1_002_000 })]);
      vi.advanceTimersByTime(500);
      const bar = shown(w.root).find(c => c.kind === 'rect' && c.calls.filter(k => k === 'SetTranslation:numbers').length > 10)!;
      expect(bar).toBeDefined();
      const y1 = bar.at()[1]!;
      vi.advanceTimersByTime(300);
      expect(bar.at()[1]!).toBeGreaterThan(y1);
      expect(bar.calls.filter(k => k.startsWith('SetMargin'))).toEqual([]);
      maintenance();
      expect(lines().some(l => l.includes('screen health'))).toBe(false);
      expect(lines().filter(l => l.includes('placement for'))).toHaveLength(2);
      money.stop();
    });

    it('rectangles that take only a typed Vector2 translation end placed by P4', () => {
      FakeWidget.ignored = new Set(['rect:margin', 'rect:translation:numbers']);
      const w = fakeMp();
      const log = vi.fn();
      const money = installMoney(w.mp, log, { press: vi.fn() });
      w.attach();
      machineFeed.receive([item(accountsView)]);
      vi.advanceTimersByTime(300);
      rectsAt(w.root, accountsView);
      expect(log.mock.calls.map(c => String(c[0]))).toContain('CyberRP: [money] placement for rect: P4');
      money.stop();
    });

    it('a rectangle no strategy places is drawn as an image, which takes the margin and still catches the click', () => {
      FakeWidget.ignored = new Set(['rect:margin', 'rect:translation:numbers', 'rect:translation:struct']);
      const w = fakeMp();
      w.mp.game.inkImageWidget = FakeImage;
      const log = vi.fn();
      const press = vi.fn(async () => {});
      const money = installMoney(w.mp, log, { press });
      const lines = () => log.mock.calls.map(c => String(c[0]));
      w.attach();
      machineFeed.receive([item(accountsView)]);
      vi.advanceTimersByTime(300);
      // Only rectangles at the origin are left (nothing tells they are misplaced): each other one walked
      // P1..P4 once and was replaced.
      for (const r of w.root.children.filter(c => c.kind === 'rect')) expect(r.at()).toEqual([0, 0]);
      expect(w.root.children.filter(c => c.kind === 'image').length).toBeGreaterThan(5);
      rectsAt(w.root, accountsView, ['image', 'rect']);
      expect(lines()).toContain('CyberRP: [money] placement for image: P1');
      expect(lines().some(l => l.includes('drawn as an image'))).toBe(true);
      maintenance();
      expect(lines().some(l => l.includes('screen health'))).toBe(false);
      // A button's fill is now an image: a click on it presses the button.
      const button = layout(accountsView, { x: 1000, y: 555 }).find(e => e.kind === 'button' && e.button === 'quit')!;
      const fill = shown(w.root).find(c => c.kind === 'image' && JSON.stringify(c.at()) === JSON.stringify([button.x, button.y])
        && JSON.stringify(c.props.size) === JSON.stringify([button.w, button.h]))!;
      expect(fill).toBeDefined();
      expect(fill.callbacks).toContain('OnRelease');
      w.release(fill);
      expect(press).toHaveBeenCalledWith(expect.objectContaining({ button: 'quit' }));
      money.stop();
    });

    it('without an image class, an unplaceable rectangle is hidden and logged; tries stay bounded', () => {
      FakeWidget.ignored = new Set(['rect:margin', 'rect:translation:numbers', 'rect:translation:struct']);
      const w = fakeMp();
      const log = vi.fn();
      const money = installMoney(w.mp, log, { press: vi.fn() });
      const lines = () => log.mock.calls.map(c => String(c[0]));
      w.attach();
      machineFeed.receive([item(accountsView)]);
      vi.advanceTimersByTime(1300);
      const rects = w.root.children.filter(c => c.kind === 'rect');
      const moves = () => rects.map(r => r.calls.filter(k => k.startsWith('SetMargin') || k.startsWith('SetTranslation')).length);
      for (let i = 0; i < 5; i++) maintenance();
      const before = moves();
      for (let i = 0; i < 10; i++) maintenance();
      expect(moves()).toEqual(before);
      // Texts are fine; every rectangle not at the origin is hidden, the full-screen panel stays.
      drawnAt(w.root, accountsView);
      const visible = rects.filter(r => r.props.visible);
      for (const r of visible) expect(r.at()).toEqual([0, 0]);
      expect(rects.filter(r => !r.props.visible).length).toBeGreaterThan(5);
      expect(lines().some(l => l.includes('rect unplaceable'))).toBe(true);
      expect(lines().some(l => l.includes('placement for rect'))).toBe(false);
      expect(lines().some(l => l.includes('screen health'))).toBe(false);
      money.stop();
    });

    it('a rectangle at the origin confirms nothing; a learned strategy that later fails is walked away from', () => {
      const w = fakeMp();
      const log = vi.fn();
      const ink = createInk(w.mp, log, { press: vi.fn(), distance: () => 0 });
      const s = ink.attach('drop_point:43', { GetGameController: () => ({ GetRootCompoundWidget: () => w.root }) })!;
      const lines = () => log.mock.calls.map(c => String(c[0]));
      const box = (x: number, y: number): Element => ({ kind: 'box', frame: 'fill', x, y, w: 10, h: 10 });
      const frames = (n: number) => { for (let i = 0; i < n; i++) ink.settle(s); };
      FakeWidget.ignored = new Set(['rect:margin']);
      ink.render(s, [box(0, 0)]);
      frames(6);
      expect(lines().some(l => l.includes('placement for rect'))).toBe(false);
      ink.render(s, [box(40, 50)]);
      frames(6);
      expect(lines()).toContain('CyberRP: [money] placement for rect: P3');
      // Later the numbers translation stops working: the next render starts with P3, walks to P4.
      FakeWidget.ignored = new Set(['rect:margin', 'rect:translation:numbers']);
      ink.render(s, [box(60, 70)]);
      frames(6);
      const r = w.root.children.find(c => c.kind === 'rect' && c.props.visible)!;
      expect(r.at()).toEqual([60, 70]);
      expect(r.calls.filter(k => k.startsWith('SetMargin'))).toEqual([]);
      expect(lines()).toContain('CyberRP: [money] placement for rect: P4');
      expect(ink.check(s)).toEqual([]);
    });

    it('the scan line never teaches its class a strategy, and a read-back trailing its motion walks nothing', () => {
      const w = fakeMp();
      const log = vi.fn();
      const ink = createInk(w.mp, log, { press: vi.fn(), distance: () => 0 });
      const s = ink.attach('drop_point:43', { GetGameController: () => ({ GetRootCompoundWidget: () => w.root }) })!;
      const lines = () => log.mock.calls.map(c => String(c[0]));
      const bar: Element = { kind: 'bar', text: '', x: 0, y: 80, w: 1000, h: 6, fontSize: 0 };
      const frames = (n: number, all = false) => { for (let i = 0; i < n; i++) ink.settle(s, all); };
      const line = () => w.root.children.find(c => c.kind === 'rect' && c.props.visible)!;
      const moves = (r: FakeWidget) => r.calls.filter(k => k.startsWith('SetMargin') || k.startsWith('SetTranslation'));
      // Placed by P3 after a walk, but its class learns nothing from it.
      FakeWidget.ignored = new Set(['rect:margin']);
      ink.render(s, [bar]);
      frames(6);
      expect(line().at()).toEqual([0, 80]);
      expect(line().calls).toContain('SetTranslation:numbers');
      expect(lines().some(l => l.includes('placement for rect'))).toBe(false);
      // A sweep, then the game reads back a position the line had a frame earlier on its course: no walk, no report.
      FakeWidget.ignored = new Set();
      ink.render(s, [bar]);
      frames(2);
      const r = line();
      ink.sweep(s, 0.5);
      r.props.translation = [0, 120];
      const before = moves(r).length;
      frames(3); frames(2, true);
      expect(moves(r)).toHaveLength(before);
      expect(r.calls.some(k => k === 'SetMargin:numbers' || k.startsWith('SetTranslation'))).toBe(false);
      expect(ink.check(s)).toEqual([]);
      // Off its course it is placed again, then walks to the strategy that works, still teaching nothing.
      FakeWidget.ignored = new Set(['rect:margin']);
      r.props.translation = [0, 0];
      frames(4, true);
      expect(r.at()[1]).toBeGreaterThanOrEqual(80);
      expect(r.calls).toContain('SetTranslation:numbers');
      expect(lines().some(l => l.includes('placement for rect'))).toBe(false);
      // A box of the next render still learns for its class.
      ink.render(s, [{ kind: 'box', text: '', frame: 'fill', x: 40, y: 50, w: 10, h: 10, fontSize: 0 }]);
      frames(6);
      expect(lines()).toContain('CyberRP: [money] placement for rect: P3');
    });
  });
});
