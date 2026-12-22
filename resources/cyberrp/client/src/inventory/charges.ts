export type ChargePool = 'heal' | 'throw';
/** The game may debit the pool just after the signal: refill a little later. */
export const REFILL_DELAY_MS = 250;

/** Refills the heal or grenade charge pool after each counted use, so only the RP stock limits uses. */
export function createChargeRefill({ refill, later, log }: {
  refill(pool: ChargePool): void;
  later(run: () => void, ms: number): void;
  log(message: string, error?: unknown): void;
}) {
  let failed = false;
  return {
    schedule(pool: ChargePool) {
      later(() => {
        try { refill(pool); }
        catch (error) { if (!failed) { failed = true; log('CyberRP: [charges] refill failed ' + pool, error); } }
      }, REFILL_DELAY_MS);
    },
  };
}
