/**
 * Minimal declarations of the Node builtins used by the reporter.
 * The package has no dependency (not even @types/node) so that it can run
 * without an install step; the reporter only uses readdirSync, readFileSync,
 * statSync, join, process.argv and process.env.
 */
declare module 'node:fs' {
  export function readdirSync(dir: string): string[];
  export function readFileSync(file: string, encoding: 'utf8'): string;
  export function statSync(file: string): { mtimeMs: number; size: number };
}

declare module 'node:path' {
  export function join(...parts: string[]): string;
  export function dirname(file: string): string;
}

declare module 'node:url' {
  export function fileURLToPath(url: string | URL): string;
}

declare module 'node:assert/strict' {
  function assert(value: unknown, message?: string): asserts value;
  namespace assert {
    function equal(actual: unknown, expected: unknown, message?: string): void;
    function deepEqual(actual: unknown, expected: unknown, message?: string): void;
    function ok(value: unknown, message?: string): asserts value;
  }
  export default assert;
}

declare module 'node:test' {
  type TestFn = (name: string, fn: () => void | Promise<void>) => void;
  const test: TestFn;
  export default test;
}

declare const process: {
  argv: string[];
  env: Record<string, string | undefined>;
  exitCode?: number;
  exit(code?: number): never;
};
