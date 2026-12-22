type Token = { item: string; n: number; expires: number };
const valid = (n: number) => Number.isSafeInteger(n) && n > 0;
/** Times supplied by now are milliseconds, like Date.now. All item identifiers are strings. */
export function createAddFilter({ now = Date.now, guardSeconds, pickupEnabled }: {
  now?: () => number; guardSeconds: number; pickupEnabled: boolean;
}) {
  const expected = new Map<string, number>();
  let signals: Token[] = [];
  let guardUntil = now() + guardSeconds * 1000;
  function consume(item: string, n: number, until = Infinity) {
    signals = signals.filter(s => s.expires > now());
    const total = signals.filter(s => s.item === item && s.expires <= until + 2000).reduce((sum, s) => sum + s.n, 0);
    let remaining = n;
    for (const s of signals) if (s.item === item && s.expires <= until + 2000) { const used = Math.min(s.n, remaining); s.n -= used; remaining -= used; }
    signals = signals.filter(s => s.n > 0);
    return total >= n;
  }
  const pickups = new Map<string, number>();
  let pending: Token[] = [];
  function signalled(item: string, n: number, until = Infinity): 'loot' | 'pickup' | 'drop' | undefined {
    const loot = consume(item, n, until);
    const expiry = pickups.get(item) ?? -Infinity;
    const pickup = expiry > now() && expiry <= until + 2000;
    if (expiry <= until + 2000) pickups.delete(item);
    if (loot) return 'loot';
    if (pickup) return pickupEnabled ? 'pickup' : 'drop';
  }
  return {
    expect(item: string, n: number) { if (valid(n)) expected.set(item, (expected.get(item) ?? 0) + n); },
    /** Cancels an announced addition that the game refused. */
    unexpect(item: string, n: number) { if (valid(n)) expected.set(item, Math.max(0, (expected.get(item) ?? 0) - n)); },
    lootSignal(item: string, n: number) { if (valid(n)) signals.push({ item, n, expires: now() + 2000 }); },
    pickupSignal(item: string) { pickups.set(item, now() + 2000); },
    spawn() { expected.clear(); signals = []; pickups.clear(); pending = []; guardUntil = now() + guardSeconds * 1000; },
    classify(item: string, n: number): 'mirror' | 'loot' | 'pickup' | 'drop' | 'pending' {
      if (!valid(n)) return 'drop';
      const count = expected.get(item) ?? 0;
      expected.set(item, Math.max(0, count - n));
      if (count >= n) return 'mirror';
      const kind = signalled(item, n);
      if (now() < guardUntil || count > 0) return 'drop';
      if (kind) return kind;
      pending.push({ item, n, expires: now() + 500 });
      return 'pending';
    },
    settle(item: string, n: number): 'pending' | 'loot' | 'pickup' | 'drop' {
      const index = pending.findIndex(p => p.item === item && p.n === n);
      if (index < 0) return 'drop';
      const kind = signalled(item, n, pending[index]!.expires);
      if (!kind && now() < pending[index]!.expires) return 'pending';
      pending.splice(index, 1);
      return kind ?? 'drop';
    },
  };
}
const isAmmo = (item: string) => /^Items\.(?:Ammo|HandgunAmmo$|RifleAmmo$|ShotgunAmmo$|SniperAmmo$)/.test(item);
export function createRemoveFilter({ now = Date.now }: { now?: () => number } = {}) {
  let consumeUntil = -Infinity;
  const healed = new Map<string, number>();
  const expected = new Map<string, number>();
  return {
    /** Mirror removals must be registered before touching the game inventory. */
    expect(item: string, n: number) { if (valid(n)) expected.set(item, (expected.get(item) ?? 0) + n); },
    /** Takes back an announced removal that the game never made. */
    unexpect(item: string, n: number) { if (valid(n)) expected.set(item, Math.max(0, (expected.get(item) ?? 0) - n)); },
    consumeSignal() { consumeUntil = now() + 1000; },
    /** The heal signal already counted one unit of `item`: a removal of it within a second is not counted again. */
    healSignal(item: string) { healed.set(item, now() + 1000); },
    classify(item: string, diff: number): 'consumed' | 'ammo' | 'mirror' | 'other' {
      const n = Math.abs(diff);
      if (!valid(n)) return 'other';
      const count = expected.get(item) ?? 0;
      expected.set(item, Math.max(0, count - n));
      if (count >= n) return 'mirror';
      if (count > 0) return 'other';
      if (isAmmo(item)) return 'ammo';
      if (n === 1 && now() < consumeUntil) {
        consumeUntil = -Infinity;
        if (now() < (healed.get(item) ?? -Infinity)) { healed.delete(item); return 'other'; }
        return 'consumed';
      }
      return 'other';
    },
  };
}
/** Records that belong to V, not to the inventory: fists, body, heads, and the underwear the game puts on by itself. */
const KEEP_RECORDS = /^Items\.(?:HolsteredFists$|w_melee_004__fists|Player[A-Za-z]*Head$|[A-Za-z]*(?:Tpp|Fpp)Head$|Player_?[A-Za-z]*Body|Underwear_)/;
export const isKeptRecord = (name: string) => KEEP_RECORDS.test(name);
/** Two throw signals within `windowMs` are the same throw. */
export function createThrowFilter({ now = Date.now, windowMs = 500 }: { now?: () => number; windowMs?: number } = {}) {
  let last = -Infinity;
  return {
    accept() {
      if (now() - last < windowMs) return false;
      last = now();
      return true;
    },
  };
}
