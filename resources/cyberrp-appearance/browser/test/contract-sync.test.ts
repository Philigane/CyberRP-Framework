import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string): string =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
/** Everything after the leading block comment: the copy may only differ in its header. */
const body = (source: string): string => source.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '');

describe('ui-contract copy', () => {
  it('is identical to the client contract, ignoring the leading comment', () => {
    const client = read('../../client/src/rpc/ui-contract.ts');
    const copy = read('../src/rpc/ui-contract.ts');
    expect(body(copy)).toBe(body(client));
  });
});
