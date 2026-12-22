export type EmitterLogger = (message: string, error: unknown) => void;

const defaultLogger: EmitterLogger = (message, error) => {
  console.error(message, error);
};

interface Listener {
  handler: (...args: any[]) => void;
  owner: string;
}

/**
 * Typed event emitter. Each listener runs in its own try/catch so a throwing
 * listener never prevents the next ones from running.
 */
export class Emitter<E extends { [K in keyof E]: (...args: any[]) => void }> {
  private readonly listeners = new Map<keyof E, Set<Listener>>();

  constructor(private readonly log: EmitterLogger = defaultLogger) {}

  on<K extends keyof E>(event: K, handler: E[K], owner = 'core'): () => void {
    const listener: Listener = { handler, owner };
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return () => {
      this.listeners.get(event)?.delete(listener);
    };
  }

  emit<K extends keyof E>(event: K, ...args: Parameters<E[K]>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of [...set]) {
      try {
        listener.handler(...args);
      } catch (err) {
        this.log(
          `CyberRP: listener of "${String(event)}" from "${listener.owner}" threw`,
          err,
        );
      }
    }
  }

  offOwner(owner: string): void {
    for (const set of this.listeners.values()) {
      for (const l of set) if (l.owner === owner) set.delete(l);
    }
  }
}
