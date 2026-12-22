/**
 * Game structs built the way the CyberMP binding takes them: `Object.assign(new game.X(), fields)`,
 * as client/src/spawn.ts does. A plain JS object given to a native setter does nothing in game, and the
 * multi-number script overloads (SetSize(w, h), SetTranslation(x, y), SetTintColor(r, g, b, a)) come
 * and go over a session (task 19), so placement goes through these.
 */
type Game = any;

/** The field names each struct has in the client types, in our argument order. */
const FIELDS = {
  Vector2: ['x', 'y'],
  HDRColor: ['Red', 'Green', 'Blue', 'Alpha'],
  inkMargin: ['left', 'top', 'right', 'bottom'],
} as const;
export type StructName = keyof typeof FIELDS;

const read = <T>(fn: () => T): T | undefined => { try { return fn(); } catch { return undefined; } };

/** The own keys of a fresh struct, or undefined when the class is missing or cannot be built. */
export function structKeys(game: Game, name: StructName): string[] | undefined {
  const ctor = read(() => game?.[name]);
  if (typeof ctor !== 'function') return undefined;
  const made = read(() => new ctor());
  if (!made || typeof made !== 'object') return undefined;
  return read(() => Object.keys(made)) ?? [];
}

export function createStructs(game: Game) {
  const names = new Map<StructName, string[] | null>();
  /** The binding's field names: the own keys of a fresh struct matched case-insensitively, else the typed ones. */
  function fields(name: StructName): string[] | null {
    if (names.has(name)) return names.get(name)!;
    const keys = structKeys(game, name);
    const got = keys === undefined ? null : FIELDS[name].map(f => keys.find(k => k.toLowerCase() === f.toLowerCase()) ?? f);
    names.set(name, got);
    return got;
  }
  /** A new typed struct, or undefined when the game has no such class (callers then use the number overload). */
  function make(name: StructName, values: number[]): unknown {
    const f = fields(name);
    if (!f) return undefined;
    const ctor = game[name];
    return read(() => Object.assign(new ctor(), Object.fromEntries(f.map((k, i) => [k, values[i]]))));
  }
  return {
    vector2: (x: number, y: number) => make('Vector2', [x, y]),
    color: (r: number, g: number, b: number, a: number) => make('HDRColor', [r, g, b, a]),
    margin: (left: number, top: number, right: number, bottom: number) => make('inkMargin', [left, top, right, bottom]),
    /** One line naming each struct's own keys in game, e.g. `Vector2{x,y} HDRColor{Red,Green,Blue,Alpha}`. */
    describe(): string {
      return (Object.keys(FIELDS) as StructName[]).map(n => {
        const keys = structKeys(game, n);
        return `${n}${keys === undefined ? ' missing' : `{${keys.join(',')}}`}`;
      }).join(' ');
    },
  };
}
export type Structs = ReturnType<typeof createStructs>;
