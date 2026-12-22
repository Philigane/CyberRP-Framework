import type { ActionDecl } from '../../../shared/ui';
import { type KeyStorage, validKey } from './storage';

export type ClientActionDecl = ActionDecl & {
  onPress(): void;
  onRelease?(): void;
};
export type ActionView = ActionDecl & {
  owner: string;
  key: string | null;
  unavailable?: boolean;
};
export interface Guard {
  allowed(action: ActionView): boolean;
}
export type BindResult =
  | { ok: true }
  | { ok: false; reason: 'forbidden' }
  | { ok: false; reason: 'conflict'; with: string };
export type KeyRegistry = ReturnType<typeof createKeyRegistry>;

export function createKeyRegistry(deps: {
  prefs: KeyStorage;
  configDefaults(): Record<string, string | null>;
  maxQuickEmotes?(): number;
  log(m: string, e?: unknown): void;
}) {
  const prefs = deps.prefs.load();
  const actions = new Map<string, { owner: string; def: ClientActionDecl }>();
  const held = new Map<string, Set<ClientActionDecl>>();
  const listeners = new Set<() => void>();
  function safely(fn: (() => void) | undefined) {
    try {
      fn?.();
    } catch (e) {
      deps.log('CyberRP: [keys] handler failed', e);
    }
  }
  function refresh() {
    for (const fn of listeners) safely(fn);
  }
  function save() {
    try {
      deps.prefs.save(prefs);
    } catch (e) {
      deps.log('CyberRP: [keys] saving preferences failed', e);
    }
    refresh();
  }
  function defaultOf(id: string) {
    const config = deps.configDefaults();
    const key = Object.hasOwn(config, id) ? config[id] : undefined;
    if (key === null || validKey(key)) return key;
    const declared = actions.get(id)?.def.defaultKey;
    return validKey(declared) ? declared : null;
  }
  function keyOf(id: string) {
    const key = Object.hasOwn(prefs.bindings, id)
      ? prefs.bindings[id]
      : undefined;
    return key === null || validKey(key) ? key : defaultOf(id);
  }
  function list(): ActionView[] {
    return [...actions.values()].map(({ owner, def }) => {
      const { onPress: _press, onRelease: _release, ...decl } = def;
      return {
        ...decl,
        owner,
        key: keyOf(def.id),
        defaultKey: defaultOf(def.id),
      };
    });
  }
  function remove(id: string) {
    const action = actions.get(id);
    if (!action) return;
    actions.delete(id);
    for (const pressed of held.values())
      if (pressed.delete(action.def)) safely(action.def.onRelease);
  }
  function release(key: string) {
    const pressed = held.get(key);
    held.delete(key);
    if (pressed) for (const def of pressed) safely(def.onRelease);
  }
  return {
    register(owner: string, def: ClientActionDecl) {
      if (actions.has(def.id))
        throw new Error(`Duplicate key action: ${def.id}`);
      actions.set(def.id, { owner, def });
      refresh();
      return () => {
        if (actions.get(def.id)?.def === def) {
          remove(def.id);
          refresh();
        }
      };
    },
    releaseOwner(owner: string) {
      for (const [id, action] of actions)
        if (action.owner === owner) remove(id);
      refresh();
    },
    keyOf,
    list,
    refresh,
    bind(
      id: string,
      key: string | null,
      options?: { replace: boolean },
    ): BindResult {
      if (key !== null && !validKey(key))
        return { ok: false, reason: 'forbidden' };
      const conflicts =
        key === null ? [] : list().filter((a) => a.id !== id && a.key === key);
      if (conflicts[0] && !options?.replace)
        return { ok: false, reason: 'conflict', with: conflicts[0].id };
      for (const conflict of conflicts) prefs.bindings[conflict.id] = null;
      Object.defineProperty(prefs.bindings, id, {
        value: key,
        writable: true,
        enumerable: true,
        configurable: true,
      });
      save();
      return { ok: true };
    },
    reset(id: string) {
      delete prefs.bindings[id];
      save();
    },
    resetAll() {
      prefs.bindings = {};
      save();
    },
    press(key: string, guard: Guard) {
      if (held.has(key)) return;
      const pressed = new Set<ClientActionDecl>();
      held.set(key, pressed);
      // Snapshot eligibility before handlers open screens.
      const eligible = list().filter((a) => a.key === key && guard.allowed(a));
      for (const action of eligible) {
        const def = actions.get(action.id)?.def;
        if (!def) continue;
        pressed.add(def);
        safely(def.onPress);
      }
    },
    release,
    releaseAll() {
      for (const key of [...held.keys()]) release(key);
    },
    onChange(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    quickEmotes() {
      return prefs.emotes.map((e) => ({ ...e }));
    },
    addQuickEmote(emote: string, loop: boolean) {
      if (prefs.emotes.length >= Math.min(10, deps.maxQuickEmotes?.() ?? 10))
        return undefined;
      let n = 1;
      while (prefs.emotes.some((e) => e.id === String(n))) n++;
      const entry = { id: String(n), emote, loop };
      prefs.emotes.push(entry);
      save();
      return { ...entry };
    },
    removeQuickEmote(id: string) {
      prefs.emotes = prefs.emotes.filter((e) => e.id !== id);
      remove(`cyberrp:emote.${id}`);
      delete prefs.bindings[`cyberrp:emote.${id}`];
      save();
    },
  };
}
