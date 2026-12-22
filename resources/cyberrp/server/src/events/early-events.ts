/** The part of `mp.events` this needs. */
export interface EventsMp {
  events: {
    on(event: string, handler: (...args: any[]) => unknown): void;
    off?(event: string, handler: (...args: any[]) => unknown): void;
    emit(event: string, ...args: any[]): void;
  };
}

type Handler = (...args: any[]) => unknown;

/**
 * The CyberMP runtime only delivers an event emitted by another resource if
 * this resource registered a listener for it while its script was loading:
 * a listener added later (after the core's async startup) never fires for
 * cross-resource emits. So the core registers its listeners synchronously at
 * load and attaches the real handlers once it is up. Until then the events
 * are ignored, which an SDK sees as "no reply" (CyberRPUnavailable).
 *
 * The runtime listener returns the handlers' results combined (a promise),
 * so a runtime that awaits its listeners (e.g. on resourceStop) waits for
 * the async work. A failing handler is logged and does not affect the others.
 */
export function preRegisterEvents(
  mp: EventsMp,
  names: readonly string[],
  log: (message: string, error?: unknown) => void = (m, e) => console.error(m, e),
): Required<EventsMp['events']> {
  const handlers = new Map<string, Handler[]>();
  for (const name of names) {
    const list: Handler[] = [];
    handlers.set(name, list);
    mp.events.on(name, (...args: unknown[]) => {
      const failed = (err: unknown) => log(`CyberRP: "${name}" handler failed`, err);
      return Promise.all(
        [...list].map((h) => {
          try {
            return Promise.resolve(h(...args)).catch(failed);
          } catch (err) {
            failed(err);
            return undefined;
          }
        }),
      );
    });
  }
  return {
    on(event, handler) {
      const list = handlers.get(event);
      if (list) list.push(handler);
      else mp.events.on(event, handler);
    },
    off(event, handler) {
      const list = handlers.get(event);
      if (list) {
        const i = list.indexOf(handler);
        if (i >= 0) list.splice(i, 1);
      } else mp.events.off?.(event, handler);
    },
    emit: (event, ...args) => mp.events.emit(event, ...args),
  };
}
