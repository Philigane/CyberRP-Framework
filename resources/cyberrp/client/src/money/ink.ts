import type { MpClient } from '@cybermp/client-types';
import type { Button } from '../../../shared/money';
import type { Element } from './layout';
import { createStructs } from './structs';

type Log = (message: string, error?: unknown) => void;
/** A game widget; typed loosely, every call goes through `step`. */
type Widget = any;
type Size = { x: number; y: number };

export const FONT = 'base\\gameplay\\gui\\fonts\\raj\\raj.inkfontfamily';
const ALIGN = { left: 0, center: 1, right: 2 } as const;
/** Events of one click arrive in a burst: the same button within this window counts once. */
export const CLICK_DEDUP_MS = 150;
/** Opacity of a button's fill: at rest, hovered, active (tab); an invisible zone keeps a trace so it is still hit. */
const FILL = { rest: 0.08, hover: 0.3, active: 0.35, zone: 0.01 } as const;
const textOpacity = (e: Element) => (e.tone === 'dim' ? 0.55 : 1);
const lineOpacity = (e: Element) => (e.tone === 'dim' ? 0.45 : 1);
/** Colours by SetTintColor(HDRColor): text, frames and lines #5ff3ff (dim by opacity), panels #071417. */
const RGB = {
  normal: [0.373, 0.953, 1], dim: [0.373, 0.953, 1], ok: [0.49, 1, 0.604], error: [1, 0.365, 0.451], panel: [0.027, 0.078, 0.09],
} as const;

/** Where a widget was put: margin position and size, in root units. */
export type Placed = { x: number; y: number; w: number; h: number };
/** A shown widget whose state read back from the game differs from its placement. */
export type Mismatch = { what: string };
/** Widgets read back further than this from their placement count as misplaced. */
const TOLERANCE = 0.5;

/**
 * The ways to put a widget at x,y, tried in this order (task 21). In game, which one works depends on
 * the widget class and comes and goes: texts take a typed margin, rectangles read back at 0,0 after it.
 * P1 margin by typed inkMargin, P2 margin by numbers, P3 translation by numbers, P4 translation by typed Vector2.
 */
export const STRATEGIES = ['P1', 'P2', 'P3', 'P4'] as const;
/** The class a widget was created as; each learns its own placement strategy. */
export type WidgetClass = 'text' | 'rect' | 'image';
/**
 * One widget of the current render. `paint` sets everything but the position; the position goes
 * through `strategy`, verified on a later frame (`settle`). `tried` counts the strategies used in this
 * render: one full pass at most. `home` is the box of the render, `at` where the widget is expected now
 * (the scan line moves).
 */
type Placement = {
  w: Widget; cls: WidgetClass; home: Placed; at: Placed; paint: (w: Widget) => void;
  strategy: number; tried: number; pending: boolean;
  /** Placed in its creation frame only, where the game loses part of it: applied again before any read. */
  fresh: boolean;
  /** Its strategy was read back right on this widget once; `retried`: re-placed with it once after a miss. */
  ok?: boolean; retried?: boolean;
  /** No strategy placed it: given up for this render (a rectangle is hidden). */
  given?: boolean;
  /**
   * The scan line's course (x, top and bottom y): it moves every frame, so a read-back anywhere on it
   * counts as placed. It never teaches its class a strategy.
   */
  track?: { x: number; top: number; bottom: number };
};

/** What one element is drawn with; `fill` is the button's background, the one hover lights up. */
type Item = { el: Element; widgets: Widget[]; fill?: Widget };

/** One machine screen we draw on: the game's root plus our widgets appended after its own children. */
export interface Surface {
  machineId: string;
  controller: unknown;
  root: Widget;
  size: Size;
  /**
   * The game's own children, by index, with their visibility before we first hid them. A child the
   * device adds after attach is recorded when first seen, so only original native states are kept.
   */
  native: Map<number, boolean>;
  /**
   * Root indices of our widgets. Ours are appended, and removed by the next render: every index past a
   * removed child moves down by one, here, in `native` and in `slots`.
   */
  ours: Set<number>;
  /** The root index of every widget of ours still on the root. */
  slots: Map<Widget, number>;
  /**
   * The widgets of the current render. Every render draws on fresh widgets and removes the previous
   * ones: in game, a widget reused for another screen keeps its first box (task 13, probe of task 14).
   */
  texts: Widget[];
  rects: Widget[];
  /** What the current render shows, in layout order. */
  items: Item[];
  /**
   * The placement of every widget of the current render. Properties set in the frame a widget is
   * created are partly lost in game, so they are applied again on the following frames.
   */
  placements: Map<Widget, Placement>;
  /** The box every widget of the current render was given (the scan line follows its sweep), for `check`. */
  expected: Map<Widget, Placed>;
  /** Old widgets the root refused to remove: hidden for good, tried again by `drop`. */
  retired: Widget[];
  bar?: Widget;
  barElement?: Element;
  shown: boolean;
}
type Hit = { surface: Surface; index: number };

type Handlers = {
  release(self: unknown, e: any, origin: (e: any) => boolean): boolean;
  hover(self: unknown, e: any, origin: (e: any) => boolean, over: boolean): boolean;
};
type Session = typeof globalThis & { __cyberrpMoney?: { hooked: boolean; handlers?: Handlers } };
const session = globalThis as Session;

const read = <T>(fn: () => T): T | undefined => { try { return fn(); } catch { return undefined; } };
/** A game vector (`x`/`y` or `X`/`Y`), or undefined when it holds no finite numbers. */
export function vec(v: unknown): { x: number; y: number } | undefined {
  const o = v as { x?: unknown; y?: unknown; X?: unknown; Y?: unknown } | null | undefined;
  if (!o || typeof o !== 'object') return undefined;
  const x = Number(o.x ?? o.X), y = Number(o.y ?? o.Y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}
/** The top-left position a widget holds as its margin (`left`/`top`, or capitalised), or undefined when unreadable. */
export function marginOf(v: unknown): { x: number; y: number } | undefined {
  const o = v as { left?: unknown; top?: unknown; Left?: unknown; Top?: unknown } | null | undefined;
  if (!o || typeof o !== 'object') return undefined;
  const x = Number(o.left ?? o.Left), y = Number(o.top ?? o.Top);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : undefined;
}
const num = (n: number) => String(Math.round(n * 10) / 10);
/**
 * Where a widget really is: margin + translation, read back from the game; a channel that cannot be
 * read counts as 0, and undefined when neither can.
 */
export function positionOf(w: Widget): { x: number; y: number } | undefined {
  const m = marginOf(read(() => w.GetMargin())), t = vec(read(() => w.GetTranslation()));
  if (!m && !t) return undefined;
  return { x: (m?.x ?? 0) + (t?.x ?? 0), y: (m?.y ?? 0) + (t?.y ?? 0) };
}
const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) <= TOLERANCE && Math.abs(a.y - b.y) <= TOLERANCE;
/** A widget expected at the origin reads back right whatever was done: it tells nothing about a strategy. */
const telling = (at: Placed) => Math.abs(at.x) > TOLERANCE || Math.abs(at.y) > TOLERANCE;
/** Read back where it should be: at its box, or for the scan line anywhere on its course (it moves every frame). */
function inPlace(p: Placement, got: { x: number; y: number }) {
  const t = p.track;
  if (!t) return near(got, p.at);
  return Math.abs(got.x - t.x) <= TOLERANCE && got.y >= t.top - TOLERANCE && got.y <= t.bottom + TOLERANCE;
}

/**
 * Draws machine screens natively on their device's own ink root and turns
 * clicks on our widgets into button presses. Never touches the camera.
 */
export function createInk(mp: MpClient, log: Log, d: {
  press(machineId: string, button: Button): void;
  /** Metres from the player, to pick between identical screens when a click cannot be matched by identity. */
  distance(machineId: string): number;
  /** Rate-limited diagnostics: `key` groups repeats of one kind of message. */
  note?(key: string, message: string): void;
  now?: () => number;
}) {
  const now = d.now ?? Date.now;
  const game = mp.game as any;
  const surfaces = new Set<Surface>();
  const byWidget = new Map<Widget, Hit>();
  const registered = new Set<Widget>();
  const lastClick = new Map<string, number>();
  const step = (what: string, fn: () => void) => {
    try { fn(); } catch (error) { log(`CyberRP: [money] ink ${what} failed`, error); }
  };
  const structs = createStructs(game);
  /** Kinds of call that fell back to the number overload, logged once each. */
  const fellBack = new Set<string>();
  /**
   * A native one-argument setter given a typed game struct (task 19: the multi-number script overloads
   * intermittently do nothing in game, plain objects always do). Falls back to `numbers` for this call
   * only when the struct cannot be built or the typed call throws.
   */
  const typed = (what: string, struct: unknown, call: (v: unknown) => void, numbers: () => void) => {
    if (struct !== undefined) {
      try { call(struct); return; } catch (error) {
        if (!fellBack.has(what)) { fellBack.add(what); log(`CyberRP: [money] ink typed ${what} refused, number overload used`, error); }
      }
    } else if (!fellBack.has(what)) {
      fellBack.add(what);
      log(`CyberRP: [money] ink typed ${what} unavailable (no game struct), number overload used`);
    }
    step(what, numbers);
  };
  /** Rate-limited by key when the caller gives a `note`. */
  const notice = (key: string, message: string) => (d.note ? d.note(key, message) : log(`CyberRP: [money] ${message}`));
  /** The strategy each widget class confirmed this session; new widgets of the class start with it. */
  const learned = new Map<WidgetClass, number>();
  const learnedLogged = new Set<string>();
  function learn(cls: WidgetClass, strategy: number) {
    learned.set(cls, strategy);
    const key = `${cls}:${strategy}`;
    if (learnedLogged.has(key)) return;
    learnedLogged.add(key);
    log(`CyberRP: [money] placement for ${cls}: ${STRATEGIES[strategy]}`);
  }
  /**
   * Puts `w` at x,y (anchored top-left) with one strategy. The position read back is margin +
   * translation, so each strategy sets its channel to what the other one lacks. P1 and P4 fall back to
   * their number form for this call when the struct cannot be built or the typed call throws.
   */
  function moveTo(w: Widget, strategy: number, x: number, y: number) {
    if (strategy <= 1) {
      const t = vec(read(() => w.GetTranslation())) ?? { x: 0, y: 0 };
      const mx = x - t.x, my = y - t.y;
      if (strategy === 0) typed('margin', structs.margin(mx, my, 0, 0), v => w.SetMargin(v), () => w.SetMargin(mx, my, 0, 0));
      else step('margin numbers', () => w.SetMargin(mx, my, 0, 0));
    } else {
      const m = marginOf(read(() => w.GetMargin())) ?? { x: 0, y: 0 };
      const tx = x - m.x, ty = y - m.y;
      if (strategy === 2) step('translation numbers', () => w.SetTranslation(tx, ty));
      else typed('translation', structs.vector2(tx, ty), v => w.SetTranslation(v), () => w.SetTranslation(tx, ty));
    }
  }
  let structsLogged = false;
  const isButton = (h: Hit) => h.surface.shown && h.surface.items[h.index]?.el.kind === 'button';

  /** Our button behind a pointer event: by identity, else by text and position, then nearest machine. */
  function locate(e: any): Hit | undefined {
    const targets = [read(() => e.GetCurrentTarget()), read(() => e.GetTarget())].filter(t => t != null);
    for (const t of targets) {
      const hit = byWidget.get(t);
      if (hit && surfaces.has(hit.surface) && isButton(hit)) return hit;
    }
    for (const t of targets) {
      const text = read(() => String(t.GetText())) ?? '';
      // Only a widget with a readable margin is matched by position (a foreign one may have none).
      const at = marginOf(read(() => t.GetMargin())) && positionOf(t);
      // A fill rectangle has no text: then only its position tells which button it is.
      if (!text && !at) continue;
      let hits: Hit[] = [];
      for (const surface of surfaces) {
        surface.items.forEach((item, index) => {
          const h = { surface, index };
          if (isButton(h) && (!text || item.el.text === text)) hits.push(h);
        });
      }
      if (at && (hits.length > 1 || !text)) {
        hits = hits.filter(h => {
          const el = h.surface.items[h.index]!.el;
          return Math.abs(el.x - at.x) < 1 && Math.abs(el.y - at.y) < 1;
        });
      }
      if (hits.length > 1) hits.sort((a, b) => d.distance(a.surface.machineId) - d.distance(b.surface.machineId));
      if (hits[0]) return hits[0];
    }
    return undefined;
  }

  const describe = (e: any) => {
    const t = read(() => e.GetTarget());
    return `target "${read(() => String(t?.GetText())) ?? ''}" at ${JSON.stringify((t && positionOf(t)) ?? null)}`;
  };

  const handlers: Handlers = {
    release(self, e, origin) {
      let hit: Hit | undefined;
      try { hit = locate(e); } catch (error) { log('CyberRP: [money] click lookup failed', error); }
      if (!hit) {
        if ([...surfaces].some(s => s.shown)) d.note?.('unmatched', `CyberRP: [money] click not matched to a bank button (${describe(e)})`);
        return origin.call(self, e);
      }
      try {
        if (!e.IsAction('click')) return true;
        const el = hit.surface.items[hit.index]!.el;
        const key = `${hit.surface.machineId}#${hit.index}`;
        const at = now();
        if (at - (lastClick.get(key) ?? -Infinity) < CLICK_DEDUP_MS) return true;
        lastClick.set(key, at);
        d.press(hit.surface.machineId, el.button!);
      } catch (error) { log('CyberRP: [money] click failed', error); }
      return true;
    },
    hover(self, e, origin, over) {
      let hit: Hit | undefined;
      try { hit = locate(e); } catch (error) { log('CyberRP: [money] hover lookup failed', error); }
      if (!hit) return origin.call(self, e);
      const item = hit.surface.items[hit.index]!;
      if (item.fill && item.el.frame !== 'none') {
        const rest = item.el.active ? FILL.active : FILL.rest;
        step('hover', () => item.fill.SetOpacity(over ? FILL.hover : rest));
      }
      return true;
    },
  };
  session.__cyberrpMoney ??= { hooked: false };
  const state = session.__cyberrpMoney;
  state.handlers = handlers;

  /** Installs the overrides once per JS realm; they call the handlers of the latest install. */
  function hook() {
    if (state.hooked) return;
    state.hooked = true;
    const guard = (name: string, run: (h: Handlers) => boolean, origin: () => boolean): boolean => {
      const h = session.__cyberrpMoney?.handlers;
      if (!h) return origin();
      try { return run(h); } catch (error) { log(`CyberRP: [money] ${name} failed`, error); return origin(); }
    };
    try {
      mp.game.override('DeviceInkGameControllerBase', 'OnButtonRelease', (self, e, origin) =>
        guard('release', h => h.release(self, e, origin), () => origin.call(self, e)));
      mp.game.override('DeviceInkGameControllerBase', 'OnButtonHoverOver', (self, e, origin) =>
        guard('hover over', h => h.hover(self, e, origin, true), () => origin.call(self, e)));
      mp.game.override('DeviceInkGameControllerBase', 'OnButtonHoverOut', (self, e, origin) =>
        guard('hover out', h => h.hover(self, e, origin, false), () => origin.call(self, e)));
    } catch (error) { log('CyberRP: [money] WARNING ink click hooks not installed', error); }
  }

  const childCount = (root: Widget): number | undefined => {
    const n = Number(read(() => root.GetNumChildren()));
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  /** Classes of the widgets we created; a rectangle the game lacks is a text. */
  const classOf = new WeakMap<object, WidgetClass>();
  /**
   * A new widget appended to the root; a rectangle falls back to a text line when the game lacks the
   * class. An image (no texture, tinted) stands in for a rectangle no strategy could place.
   */
  function create(kind: WidgetClass, s: Surface): Widget {
    let w: Widget;
    let cls: WidgetClass = 'text';
    if (kind === 'rect' && typeof game.inkRectangleWidget === 'function') {
      w = new game.inkRectangleWidget(); cls = 'rect';
    } else if (kind === 'image' && typeof game.inkImageWidget === 'function') {
      w = new game.inkImageWidget(); cls = 'image';
    } else {
      w = new game.inkTextWidget();
      step('font', () => w.SetFontFamily(FONT, 'Semi-Bold'));
    }
    classOf.set(w, cls);
    step('reparent', () => w.Reparent(s.root));
    // Appended last; without a readable count, assume nothing else was added since.
    const n = childCount(s.root);
    const index = n !== undefined ? n - 1 : s.native.size + s.ours.size;
    s.ours.add(index);
    s.slots.set(w, index);
    return w;
  }

  /**
   * Takes our `widgets` off the root and forgets them. Each removal moves the later children down by
   * one, so the recorded indices (ours, native, slots) follow. A widget the root keeps (its count did
   * not drop) stays hidden, at its index, in `retired`.
   */
  function remove(s: Surface, widgets: Widget[]) {
    const order = widgets.filter(w => s.slots.has(w)).sort((a, b) => s.slots.get(b)! - s.slots.get(a)!);
    for (const w of order) {
      hide(w);
      registered.delete(w);
      const before = childCount(s.root);
      read(() => s.root.RemoveChild(w));
      const after = childCount(s.root);
      if (before !== undefined && after !== undefined && after >= before) {
        if (!s.retired.includes(w)) s.retired.push(w);
        continue;
      }
      const gone = s.slots.get(w)!;
      s.slots.delete(w);
      s.retired = s.retired.filter(r => r !== w);
      const down = (i: number) => (i > gone ? i - 1 : i);
      s.ours = new Set([...s.ours].filter(i => i !== gone).map(down));
      s.native = new Map([...s.native].map(([i, v]) => [down(i), v] as [number, boolean]));
      for (const [other, i] of s.slots) s.slots.set(other, down(i));
    }
  }

  /**
   * Box last: content, alignment and fit are set first, so a fresh widget lays out like a reused one.
   * The position is set after the paint by the widget's placement strategy.
   */
  function box(w: Widget, width: number, height: number) {
    step('fit to content', () => w.SetFitToContent(false));
    step('anchor', () => w.SetAnchor(0)); // top-left
    typed('anchor point', structs.vector2(0, 0), v => w.SetAnchorPoint(v), () => w.SetAnchorPoint(0, 0));
    // Native one-number setters: in game they took the size while SetSize(w, h) did not (task 19).
    step('width', () => w.SetWidth(width));
    step('height', () => w.SetHeight(height));
  }
  function look(w: Widget, tone: Element['tone'], opacity: number, interactive: boolean, panel = false) {
    const [r, g, b] = RGB[panel ? 'panel' : tone ?? 'normal'];
    typed('tint colour', structs.color(r, g, b, 1), v => w.SetTintColor(v), () => w.SetTintColor(r, g, b, 1));
    step('opacity', () => w.SetOpacity(opacity));
    step('interactive', () => w.SetInteractive(interactive));
    step('show', () => w.SetVisible(true));
  }
  function label(w: Widget, el: Element, interactive: boolean) {
    step('fit to content', () => w.SetFitToContent(false));
    step('font size', () => w.SetFontSize(Math.round(el.fontSize)));
    step('align', () => w.SetHorizontalAlignment(ALIGN[el.align ?? 'center']));
    step('valign', () => w.SetVerticalAlignment(1));
    step('text', () => w.SetText(el.text));
    box(w, el.w, el.h);
    look(w, el.tone, textOpacity(el), interactive);
  }
  function register(s: Surface, w: Widget) {
    if (registered.has(w)) return;
    registered.add(w);
    for (const [event, fn] of [['OnRelease', 'OnButtonRelease'], ['OnHoverOver', 'OnButtonHoverOver'], ['OnHoverOut', 'OnButtonHoverOut']]) {
      step(`callback ${event}`, () => w.RegisterToCallback(event, s.controller, fn));
    }
  }

  /** Hides every child that is not ours, recording the original visibility of any new one. */
  function hideNative(s: Surface) {
    const count = childCount(s.root) ?? s.native.size + s.ours.size;
    for (let i = 0; i < count; i++) {
      if (s.ours.has(i)) continue;
      const c = read(() => s.root.GetWidgetByIndex(i));
      if (!c) continue;
      if (!s.native.has(i)) s.native.set(i, read(() => !!c.IsVisible()) ?? true);
      step('hide native', () => c.SetVisible(false));
    }
  }
  function hide(w: Widget) {
    byWidget.delete(w);
    step('interactive off', () => w.SetInteractive(false));
    step('hide', () => w.SetVisible(false));
  }

  /** Paints the widget and puts it where it is expected now with its strategy; verified on a later frame. */
  function apply(s: Surface, p: Placement) {
    if (p.given && p.cls !== 'text') return;
    s.expected.set(p.w, p.at);
    p.paint(p.w);
    moveTo(p.w, p.strategy, p.at.x, p.at.y);
    if (!p.fresh) p.pending = true;
  }
  /**
   * A rectangle no strategy placed is drawn again as an image (if the game has the class) that walks
   * the strategies anew; else it is hidden, a text is left as it is. Logged.
   */
  function giveUp(s: Surface, p: Placement) {
    const old = p.w;
    const slot = s.rects.indexOf(old);
    const where = `${num(p.at.x)},${num(p.at.y)}`;
    if (p.cls === 'rect' && typeof game.inkImageWidget === 'function') {
      const img = create('image', s);
      const wasRegistered = registered.has(old), hit = byWidget.get(old);
      remove(s, [old]);
      if (slot >= 0) s.rects[slot] = img;
      for (const item of s.items) {
        item.widgets = item.widgets.map(w => (w === old ? img : w));
        if (item.fill === old) item.fill = img;
      }
      if (s.bar === old) s.bar = img;
      if (hit) byWidget.set(img, hit);
      if (wasRegistered) register(s, img);
      s.placements.delete(old); s.expected.delete(old);
      p.w = img; p.cls = 'image'; p.strategy = learned.get('image') ?? 0; p.tried = 1;
      s.placements.set(img, p);
      notice('rect fallback', `rect#${slot} at ${where}: no placement strategy took, drawn as an image`);
      p.ok = false; p.retried = false; p.fresh = true;
      apply(s, p);
      return;
    }
    p.given = true;
    p.pending = false;
    if (p.cls === 'text') {
      notice('text unplaceable', `text unplaceable: "${read(() => String(old.GetText())) ?? ''}" at ${where}, left as it is`);
      return;
    }
    hide(old);
    s.expected.delete(old);
    notice('rect unplaceable', `rect unplaceable: ${p.cls === 'image' ? 'image' : 'rect'}#${slot} at ${where}, hidden`);
  }
  /**
   * Reads back where the widgets placed on earlier frames are (`all`: every widget, else only the ones
   * placed since their last read). A widget placed only in its creation frame is applied again first.
   * Right: its strategy is confirmed for its class (never by the scan line, whose read-back may trail its
   * motion: it only has to be on its course). Wrong: the widget is placed again with the next
   * strategy, one full pass at most per render, then `giveUp`; a widget its strategy already placed
   * right is first re-placed once with it (something else may have moved it).
   */
  function settle(s: Surface, all = false) {
    if (!s.shown) return;
    for (const p of [...s.placements.values()]) {
      if (p.given) continue;
      if (p.fresh) { p.fresh = false; apply(s, p); continue; }
      if (!p.pending && !all) continue;
      const got = positionOf(p.w);
      p.pending = false;
      if (!got) continue; // nothing readable: nothing to learn
      if (inPlace(p, got)) {
        p.ok = true;
        if (!p.track && telling(p.at) && learned.get(p.cls) !== p.strategy) learn(p.cls, p.strategy);
        continue;
      }
      if (p.ok && !p.retried) {
        p.retried = true;
        moveTo(p.w, p.strategy, p.at.x, p.at.y);
        p.pending = true;
        continue;
      }
      p.ok = false;
      if (p.tried >= STRATEGIES.length) { giveUp(s, p); continue; }
      p.strategy = (p.strategy + 1) % STRATEGIES.length;
      p.tried++;
      moveTo(p.w, p.strategy, p.at.x, p.at.y);
      p.pending = true;
    }
  }

  return {
    hook,
    /** Takes over the screen of a device object; undefined while its screen is not there. Creates no widget. */
    attach(machineId: string, object: any): Surface | undefined {
      const controller = read(() => object.GetGameController());
      if (!controller) return undefined;
      const root = read(() => controller.GetRootCompoundWidget()) ?? read(() => controller.GetRootWidget());
      if (!root) return undefined;
      const got = read(() => root.GetSize()) as { x?: number; y?: number; X?: number; Y?: number } | undefined;
      const x = got?.x ?? got?.X ?? 0, y = got?.y ?? got?.Y ?? 0;
      const size = x > 10 && y > 10 ? { x, y } : { x: 1000, y: 555 };
      const count = childCount(root) ?? 0;
      const native = new Map<number, boolean>();
      for (let i = 0; i < count; i++) native.set(i, read(() => !!root.GetWidgetByIndex(i)?.IsVisible()) ?? true);
      hook();
      const surface: Surface = {
        machineId, controller, root, size, native, ours: new Set(), slots: new Map(), texts: [], rects: [], items: [],
        placements: new Map(), expected: new Map(), retired: [], shown: false,
      };
      surfaces.add(surface);
      return surface;
    },
    /**
     * False when the screen is gone or lost children (rebuilt). Children the device appends are
     * absorbed by the next render; an unreadable count is not a reason to rebuild.
     */
    valid(s: Surface, object: any): boolean {
      const controller = read(() => object.GetGameController());
      const root = controller && (read(() => controller.GetRootCompoundWidget()) ?? read(() => controller.GetRootWidget()));
      if (!root) return false;
      const count = childCount(root);
      return count === undefined || count >= s.native.size + s.ours.size;
    },
    /** Hides children the device appended since the last render (they are recorded as native). */
    refresh(s: Surface) { if (s.shown) hideNative(s); },
    /**
     * Draws `elements` on fresh widgets, placed in their creation frame (and again by `reapply`), and
     * removes the previous render's widgets from the root.
     */
    render(s: Surface, elements: Element[]) {
      if (!structsLogged) { structsLogged = true; log(`CyberRP: [money] ink structs: ${structs.describe()}`); }
      remove(s, [...s.texts, ...s.rects, ...s.retired]);
      s.texts = []; s.rects = [];
      // Clicks of a burst older than the dedup window are forgotten; a burst in progress still counts once.
      const at = now();
      for (const [key, time] of lastClick) if (key.startsWith(`${s.machineId}#`) && at - time >= CLICK_DEDUP_MS) lastClick.delete(key);
      hideNative(s);
      s.placements = new Map();
      s.expected = new Map();
      /**
       * Paints and places `w` now and keeps it for `reapply` and `settle`; from then it is expected at
       * the given box. It starts with the strategy its class learned.
       */
      const place = (w: Widget, at: Placed, paint: (w: Widget) => void) => {
        const cls = classOf.get(w) ?? 'text';
        const box = { x: at.x, y: at.y, w: at.w, h: at.h };
        const p: Placement = { w, cls, home: box, at: box, paint, strategy: learned.get(cls) ?? 0, tried: 1, pending: false, fresh: true };
        s.placements.set(w, p);
        apply(s, p);
        return p;
      };
      const text = () => { const w = create('text', s); s.texts.push(w); return w; };
      const rect = () => { const w = create('rect', s); s.rects.push(w); return w; };
      const thick = Math.max(2, Math.round(s.size.y / 185));
      /** Four thin rectangles: a frame from shapes the game surely has. */
      const outline = (el: Element, into: Widget[]) => {
        const sides: [number, number, number, number][] = [
          [el.x, el.y, el.w, thick], [el.x, el.y + el.h - thick, el.w, thick],
          [el.x, el.y, thick, el.h], [el.x + el.w - thick, el.y, thick, el.h],
        ];
        for (const [x, y, w, h] of sides) {
          const r = rect();
          place(r, { x, y, w, h }, v => { box(v, w, h); look(v, el.tone, lineOpacity(el), false); });
          into.push(r);
        }
      };
      s.items = [];
      s.bar = undefined; s.barElement = undefined;
      elements.forEach((el, index) => {
        const item: Item = { el, widgets: [] };
        if (el.kind === 'text') {
          const w = text();
          place(w, el, v => label(v, el, false));
          item.widgets.push(w);
        } else if (el.kind === 'box' || el.kind === 'bar') {
          if (el.kind === 'box' && el.frame !== 'fill') outline(el, item.widgets);
          else {
            const r = rect();
            const panel = el.kind === 'box' && (el.opacity ?? 1) < 0.5 && el.w * el.h > s.size.x * s.size.y / 4;
            const p = place(r, el, v => { box(v, el.w, el.h); look(v, el.tone, el.kind === 'bar' ? 0.9 : el.opacity ?? 1, false, panel); });
            item.widgets.push(r);
            if (el.kind === 'bar') {
              s.bar = r; s.barElement = el;
              p.track = { x: el.x, top: el.y, bottom: Math.max(el.y, barBottom(s, el)) };
            }
          }
        } else {
          // A button is hit over its whole box: its fill and its label both catch the click.
          const zone = el.frame === 'none';
          const f = rect();
          place(f, el, v => { box(v, el.w, el.h); look(v, el.tone, zone ? el.opacity ?? FILL.zone : el.active ? FILL.active : FILL.rest, true, zone); });
          item.fill = f;
          item.widgets.push(f);
          if (!zone) outline(el, item.widgets);
          if (!zone || el.text) {
            const w = text();
            place(w, el, v => label(v, el, true));
            item.widgets.push(w);
          }
          for (const w of [f, item.widgets[item.widgets.length - 1]]) {
            register(s, w);
            byWidget.set(w, { surface: s, index });
          }
        }
        s.items.push(item);
      });
      s.shown = true;
    },
    /**
     * Applies every placement of the current render again, each with its own strategy (fresh widgets may
     * lose some in their first frame); the scan line goes back to the top of its sweep.
     */
    reapply(s: Surface) {
      if (!s.shown) return;
      for (const p of [...s.placements.values()]) { p.at = p.home; p.fresh = false; apply(s, p); }
    },
    settle,
    /**
     * Health check: every shown widget's position (margin + translation), size and visibility read back
     * from the game against its placement. A value the game does not give back is not counted. Only
     * widgets whose strategy was read back right once on them, or that were given up: the others are
     * still walking the strategies (`settle`).
     */
    check(s: Surface): Mismatch[] {
      if (!s.shown) return [];
      const out: Mismatch[] = [];
      for (const [widget, want] of s.expected) {
        const p = s.placements.get(widget);
        if (p && !p.ok && !p.given) continue;
        let pool: 'text' | 'rect' = 'text';
        let slot = s.texts.indexOf(widget);
        if (slot < 0) { pool = 'rect'; slot = s.rects.indexOf(widget); }
        const wrong: string[] = [];
        const at = positionOf(widget);
        if (at && !(p ? inPlace(p, at) : near(at, want))) {
          wrong.push(`at ${num(at.x)},${num(at.y)} not ${num(want.x)},${num(want.y)}`);
        }
        const size = vec(read(() => widget.GetSize()));
        if (size && (Math.abs(size.x - want.w) > TOLERANCE || Math.abs(size.y - want.h) > TOLERANCE)) {
          wrong.push(`size ${num(size.x)}x${num(size.y)} not ${num(want.w)}x${num(want.h)}`);
        }
        if (read(() => widget.IsVisible()) === false) wrong.push('hidden');
        if (wrong.length) {
          const text = pool === 'text' ? ` "${read(() => String(widget.GetText())) ?? ''}"` : '';
          out.push({ what: `${pool}#${slot}${text} ${wrong.join(', ')}` });
        }
      }
      return out;
    },
    /** Moves the scan line with the strategy its widget uses; `progress` 0 = top of its sweep, 1 = bottom. */
    sweep(s: Surface, progress: number) {
      const el = s.barElement;
      const p = s.bar && s.placements.get(s.bar);
      if (!s.shown || !el || !p || p.given) return;
      const y = el.y + Math.min(1, Math.max(0, progress)) * Math.max(0, barBottom(s, el) - el.y);
      p.at = { x: el.x, y, w: el.w, h: el.h };
      s.expected.set(p.w, p.at);
      moveTo(p.w, p.strategy, el.x, y);
      p.pending = true;
    },
    /** Gives the screen back to the game: its children as they were, ours hidden. */
    restore(s: Surface) {
      for (const w of [...s.texts, ...s.rects]) hide(w);
      s.items = [];
      s.placements = new Map();
      s.expected = new Map();
      s.bar = undefined; s.barElement = undefined;
      s.native.forEach((visible, i) => {
        const c = read(() => s.root.GetWidgetByIndex(i));
        if (c) step('show native', () => c.SetVisible(visible));
      });
      s.shown = false;
    },
    /**
     * The surface is not ours anymore (screen rebuilt or object gone): our widgets leave the root, so a
     * new attach on the same root only sees the game's children. Call `restore` first if the root lives.
     */
    drop(s: Surface) {
      for (const w of [...s.texts, ...s.rects, ...s.retired]) {
        read(() => w.SetVisible(false));
        read(() => w.SetInteractive(false));
        read(() => s.root.RemoveChild(w));
        byWidget.delete(w); registered.delete(w);
      }
      s.texts = []; s.rects = [];
      s.slots = new Map();
      s.items = [];
      s.placements = new Map();
      s.expected = new Map();
      s.retired = [];
      s.shown = false;
      surfaces.delete(s);
      for (const key of [...lastClick.keys()]) if (key.startsWith(`${s.machineId}#`)) lastClick.delete(key);
    },
  };
}
export type Ink = ReturnType<typeof createInk>;
/** The lowest top the scan line sweeps to. */
const barBottom = (s: Surface, el: Element) => s.size.y * 0.97 - el.h;
