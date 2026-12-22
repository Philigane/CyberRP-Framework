import type { LoadingScreenOptions, LoadingTicket } from '@cyberrp/sdk/types';

type Display = Omit<LoadingScreenOptions, 'timeoutMs'>;
type Patch = Partial<Display>;
type Entry = Display & { timer: ReturnType<typeof setTimeout>; owner: string };

export function createLoadingScreens(render: (state: Display | null) => void) {
  const pending = new Map<string, Entry>();
  let nextId = 0;
  let previous: Display | null = null;
  let fallback: Display | null = null;

  function draw(force = false) {
    const current = Array.from(pending.values()).at(-1) ?? fallback;
    if (!force && current?.title === previous?.title && current?.detail === previous?.detail &&
        current?.progress === previous?.progress) return;
    if (!current) previous = null;
    else {
      const { title, detail, progress } = current;
      previous = { title, ...(detail !== undefined ? { detail } : {}), ...(progress !== undefined ? { progress } : {}) };
    }
    render(previous);
  }

  function end(owner: string, id: string) {
    const key = owner + ':' + id;
    const entry = pending.get(key);
    if (!entry) return;
    clearTimeout(entry.timer);
    pending.delete(key);
    draw();
  }

  function update(owner: string, id: string, patch: Patch) {
    const entry = pending.get(owner + ':' + id);
    if (!entry || !patch || typeof patch !== 'object') return;
    if (typeof patch.title === 'string' && patch.title.trim()) entry.title = patch.title.slice(0, 180);
    if (typeof patch.detail === 'string') entry.detail = patch.detail.slice(0, 360);
    if (typeof patch.progress === 'number' && Number.isFinite(patch.progress)) {
      entry.progress = Math.max(0, Math.min(100, Math.round(patch.progress)));
    } else if (Object.hasOwn(patch, 'progress')) delete entry.progress;
    draw();
  }

  function begin(owner: string, id: string, options: LoadingScreenOptions) {
    if (typeof owner !== 'string' || typeof id !== 'string' || !options ||
        typeof options.title !== 'string' || !options.title.trim()) return;
    const key = owner + ':' + id;
    if (pending.has(key)) return;
    const timeout = Number.isFinite(options.timeoutMs) ? Math.max(1000, Math.min(90000, options.timeoutMs!)) : 45000;
    pending.set(key, { owner, title: options.title.slice(0, 180), timer: setTimeout(() => end(owner, id), timeout) });
    update(owner, id, options);
  }

  return {
    begin,
    update,
    end,
    draw,
    setFallback(state: Display | null) {
      fallback = state;
      draw();
    },
    clearOwner(owner: string) {
      for (const [key, entry] of pending) {
        if (entry.owner !== owner) continue;
        clearTimeout(entry.timer);
        pending.delete(key);
      }
      draw();
    },
    start(options: LoadingScreenOptions): LoadingTicket {
      const owner = 'cyberrp';
      const id = String(++nextId);
      begin(owner, id, options);
      return {
        update: (patch) => update(owner, id, patch),
        end: () => end(owner, id),
      };
    },
  };
}


const defaultSteps = new Set(['identity', 'description', 'appearance', 'outfit', 'origin']);

export function createDraftLoading(start: (options: LoadingScreenOptions) => LoadingTicket) {
  let current: { step: string; ticket: LoadingTicket } | undefined;

  function cancel() {
    current?.ticket.end();
    current = undefined;
  }

  return {
    cancel,
    show(step: string) {
      const previous = current;
      current = defaultSteps.has(step) ? {
        step,
        ticket: start({ title: 'loading.creation', detail: 'loading.draft.' + step, timeoutMs: 45000 }),
      } : undefined;
      previous?.ticket.end();
    },
    ready(step: string) {
      if (current?.step === step || (step === 'appearance-error' &&
          (current?.step === 'appearance' || current?.step === 'outfit'))) cancel();
    },
  };
}
