/**
 * Debounced autosave of a creation step. `flush` sends what is pending right
 * away (leaving the step must not lose the last keystrokes); `discard` drops
 * it (the step is being completed with the same data).
 */
export function createDraftSaver<T>(
  send: (data: T) => Promise<unknown>,
  onError: (error: unknown) => void,
  delayMs = 500,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { data: T } | undefined;

  const flush = async (): Promise<void> => {
    clearTimeout(timer);
    if (!pending) return;
    const { data } = pending;
    pending = undefined;
    try {
      await send(data);
    } catch (e) {
      onError(e);
    }
  };

  return {
    schedule(data: T): void {
      pending = { data };
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), delayMs);
    },
    flush,
    discard(): void {
      clearTimeout(timer);
      pending = undefined;
    },
  };
}
