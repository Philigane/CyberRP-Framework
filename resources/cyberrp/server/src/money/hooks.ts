import type { HookInput, HookOp, HookResult } from './session';

/** A hook answers `{ refuse }`, `{ fee }` or nothing. Anything else is a refusal. */
export type HookHandler = (input: HookInput) => { refuse: string } | { fee: number } | void;

type Entry = { owner: string; op: HookOp; handler: HookHandler };
const FAILED: HookResult = { ok: false, reason: 'hook' };

/**
 * Validation hooks registered by resources. Run in registration order: the
 * first refusal wins, fees add up. A hook that throws or answers something
 * invalid refuses (logged), so a broken resource cannot let an operation through.
 */
export function createHooks(d: { log?(message: string, error?: unknown): void } = {}) {
  const entries: Entry[] = [];
  const log = d.log ?? (() => {});

  return {
    register(owner: string, op: HookOp, handler: HookHandler): () => void {
      const entry: Entry = { owner, op, handler };
      entries.push(entry);
      return () => {
        const index = entries.indexOf(entry);
        if (index >= 0) entries.splice(index, 1);
      };
    },
    run(op: HookOp, input: HookInput): HookResult {
      let fee = 0;
      for (const entry of [...entries]) {
        if (entry.op !== op) continue;
        let answer: unknown;
        try {
          answer = entry.handler({ ...input });
        } catch (error) {
          log(`CyberRP: [money] hook of ${entry.owner} on ${op} threw, refusing`, error);
          return FAILED;
        }
        if (answer === undefined) continue;
        const a = answer as { refuse?: unknown; fee?: unknown } | null;
        if (a !== null && typeof a === 'object' && !(answer instanceof Promise)) {
          if (typeof a.refuse === 'string') {
            return a.refuse ? { ok: false, reason: 'hook', message: a.refuse } : FAILED;
          }
          if (typeof a.fee === 'number' && Number.isSafeInteger(a.fee) && a.fee >= 0) {
            fee += a.fee;
            if (Number.isSafeInteger(fee)) continue;
            log(`CyberRP: [money] fees on ${op} overflow after the hook of ${entry.owner}, refusing`);
            return FAILED;
          }
        }
        log(`CyberRP: [money] hook of ${entry.owner} on ${op} gave an invalid answer, refusing`, answer);
        return FAILED;
      }
      return { ok: true, fee };
    },
    releaseOwner(owner: string): void {
      for (let i = entries.length - 1; i >= 0; i--) if (entries[i]!.owner === owner) entries.splice(i, 1);
    },
  };
}
export type HookRegistry = ReturnType<typeof createHooks>;
