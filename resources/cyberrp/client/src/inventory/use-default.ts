/** How long the game gets to remove the copy it consumed before we do it ourselves. */
export const USE_TIMEOUT_MS = 3000;

export interface DefaultUseDeps {
  animate(item: string): void;
  quantityOf(item: string): number;
  /** Adds one copy to the game, announced to the add filter. */
  give(item: string): void;
  /** Whether `ItemActionsHelper.ConsumeItem` can be called at runtime. */
  native(): boolean;
  /** Makes the game consume that copy (animation and effect). */
  consume(item: string): string | void;
  /** Without the helper: applies the effects of the record consume action to V. No game copy involved. */
  applyEffects(item: string): void;
  /** Journals what the helper exposes; called once, at the first failure of the effects path. */
  diagnose(): void;
  /** Removes one copy from the game, announced to the remove filter. */
  take(item: string): void;
  /** Takes back the announced removal the game never made. */
  forgive(item: string): void;
  later(run: () => void, ms: number): void;
  log(message: string, error?: unknown): void;
}

/**
 * Food, drinks and other consumables: the server already took one from the stack, so the client
 * puts one copy in the game, lets the game eat it, and cleans up when the game keeps it.
 */
export function createDefaultUse(deps: DefaultUseDeps) {
  const { quantityOf, give, consume, native, applyEffects, diagnose, take, forgive, later, log } = deps;
  let diagnosed = false;
  function animate(item: string) {
    try { deps.animate(item); }
    catch (error) { log('CyberRP: item animation failed', error); }
  }
  const clean = (item: string) => { forgive(item); take(item); };
  return {
    use(item: string) {
      if (!native()) {
        log(`CyberRP: [inventory] use ${item} via record effects`);
        try { applyEffects(item); animate(item); } catch (error) {
          log(`CyberRP: [inventory] use failed ${item}`, error);
          if (!diagnosed) { diagnosed = true; try { diagnose(); } catch { /* diagnostics only */ } }
        }
        return;
      }
      const baseline = quantityOf(item);
      try { give(item); } catch (error) { log(`CyberRP: [inventory] use failed ${item}`, error); return; }
      try { log(`CyberRP: [inventory] use ${item} via ItemActionsHelper.${consume(item) ?? 'ConsumeItem'}`); } catch (error) {
        log(`CyberRP: [inventory] use failed ${item}`, error);
        try { clean(item); } catch (inner) { log(`CyberRP: [inventory] use cleanup failed ${item}`, inner); }
        return;
      }
      animate(item);
      later(() => {
        try { if (quantityOf(item) > baseline) clean(item); }
        catch (error) { log(`CyberRP: [inventory] use cleanup failed ${item}`, error); }
      }, USE_TIMEOUT_MS);
    },
  };
}
