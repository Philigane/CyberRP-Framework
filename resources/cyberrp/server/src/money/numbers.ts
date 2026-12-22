const NUMBER_PATTERN = /^MB-\d{4}-\d{4}$/;

export const isNumber = (s: string): boolean => NUMBER_PATTERN.test(s);

const block = (random: () => number): string =>
  String(Math.floor(random() * 10000)).padStart(4, '0');

/** Draws an account number `MB-dddd-dddd` that `taken` does not know yet. */
export function drawNumber(taken: (n: string) => boolean, random: () => number = Math.random): string {
  for (;;) {
    const n = `MB-${block(random)}-${block(random)}`;
    if (!taken(n)) return n;
  }
}
