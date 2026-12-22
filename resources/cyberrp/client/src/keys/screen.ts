import {
  type EmoteSelection,
  emotes,
  getWorkspot,
  isEmote,
} from '../../../shared/emotes';
import type { CapturedKey, KeybindsView } from '../../../shared/keybinds';
import { createCapture } from './capture';
import type { KeyRegistry } from './registry';

export function createKeybindsScreen(deps: {
  registry: KeyRegistry;
  free(): boolean;
  loaded(): boolean;
  isOpen(): boolean;
  show(): void;
  close(): void;
  maxQuickEmotes(): number;
  view(view: KeybindsView): void;
  captured(key: CapturedKey): void;
  capturing(on: boolean): void;
  currentEmote(): string | null;
  selectEmote(selection: EmoteSelection): Promise<boolean>;
  log(m: string, e?: unknown): void;
}) {
  let serial = 0;
  const capture = createCapture({
    onKey: (key) => deps.captured({ key, status: 'key', serial: ++serial }),
    onCancel: () =>
      deps.captured({ key: 'IK_Escape', status: 'cancel', serial: ++serial }),
    onForbidden: (key) =>
      deps.captured({ key, status: 'forbidden', serial: ++serial }),
    changed: (on) => {
      deps.capturing(on);
      deps.log(`CyberRP: [keys] capture ${on}`);
    },
  });
  const quick = new Map<string, () => void>();
  let syncing = false;
  function refresh() {
    if (syncing) return;
    syncing = true;
    try {
      const entries = deps.registry
        .quickEmotes()
        .slice(0, deps.maxQuickEmotes());
      for (const [id, off] of quick)
        if (!entries.some((e) => e.id === id)) {
          off();
          quick.delete(id);
        }
      for (const entry of entries)
        if (!quick.has(entry.id)) {
          quick.set(
            entry.id,
            deps.registry.register('cyberrp:quick-emotes', {
              id: `cyberrp:emote.${entry.id}`,
              label:
                getWorkspot(entry.emote)
                  ?.workspot.split('\\')
                  .at(-1)
                  ?.replace(/\.workspot$/, '')
                  .replace(/^player_+/, '')
                  .replace(/_+/g, ' ') || entry.emote,
              category: 'emotes',
              defaultKey: null,
              onPress: () => {
                if (!Object.hasOwn(emotes, entry.emote)) return;
                const selection =
                  deps.currentEmote() === entry.emote
                    ? null
                    : entry.loop && getWorkspot(entry.emote)
                      ? { emote: entry.emote, loop: true as const }
                      : entry.emote;
                void deps
                  .selectEmote(selection)
                  .catch((e) =>
                    deps.log('CyberRP: [keys] quick emote failed', e),
                  );
              },
            }),
          );
        }
      if (deps.isOpen())
        deps.view({
          actions: deps.registry.list().map((a) => {
            const entry = entries.find((e) => a.id === `cyberrp:emote.${e.id}`);
            return {
              ...a,
              ...(entry && !isEmote(entry.emote) ? { unavailable: true } : {}),
            };
          }),
          emotes: entries,
          maxQuickEmotes: deps.maxQuickEmotes(),
        });
    } finally {
      syncing = false;
    }
  }
  deps.registry.onChange(refresh);
  refresh();
  return {
    refresh,
    input: capture.input,
    open() {
      if (!deps.loaded() || (!deps.isOpen() && !deps.free())) {
        deps.log('CyberRP: [keys] opening refused: busy');
        return;
      }
      deps.show();
      refresh();
      deps.log('CyberRP: [keys] screen opened');
    },
    close() {
      capture.set(false);
      deps.close();
      deps.log('CyberRP: [keys] screen closed');
    },
    bind(input: { id: string; key: string | null; replace?: boolean }) {
      if (
        !deps.isOpen() ||
        !deps.loaded() ||
        !deps.registry.list().some((a) => a.id === input.id)
      )
        return { ok: false as const, reason: 'forbidden' as const };
      return deps.registry.bind(input.id, input.key, {
        replace: input.replace === true,
      });
    },
    /** A key the page caught while it had the keyboard: the game gets no key events then. */
    captureKey(key: string | undefined) {
      if (!deps.isOpen() || !deps.loaded()) return false;
      deps.log(`CyberRP: [keys] page key ${String(key)}`);
      return capture.take(key ?? 'IK_None');
    },
    capture(input: { on: boolean }) {
      if (!deps.isOpen() || !deps.loaded()) return false;
      deps.registry.releaseAll();
      capture.set(input.on);
      return true;
    },
    reset(input: { id?: string }) {
      if (!deps.isOpen() || !deps.loaded()) return false;
      if (input.id) deps.registry.reset(input.id);
      else deps.registry.resetAll();
      return true;
    },
    addEmote(input: { emote: string; loop: boolean }) {
      if (!deps.isOpen() || !deps.loaded() || !isEmote(input.emote))
        return false;
      return !!deps.registry.addQuickEmote(
        input.emote,
        input.loop && !!getWorkspot(input.emote),
      );
    },
    removeEmote(input: { id: string }) {
      if (!deps.isOpen() || !deps.loaded()) return false;
      quick.get(input.id)?.();
      quick.delete(input.id);
      deps.registry.removeQuickEmote(input.id);
      return true;
    },
  };
}
