import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '../src/styles/index.css'), 'utf8');

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

describe('CP77 theme', () => {
  it('declares the CP77 role tokens', () => {
    for (const token of [
      '--color-red: #ff6158',
      '--color-edge: #5e2c2a',
      '--color-yellow: #fcee0a',
      '--color-cyan: #5ef6ff',
      '--color-void: #0a0a0f',
      '--color-panel: #121218',
      '--color-fg: #fff1ea',
      '--color-dim: #bd9f9e',
      '--font-sans: Rajdhani',
    ]) {
      expect(css).toContain(token);
    }
  });

  it('keeps the old names as aliases', () => {
    expect(css).toContain('--color-neon: var(--color-cyan)');
    expect(css).toContain('--color-hot: var(--color-red)');
    expect(css).toContain('--color-line: var(--color-edge)');
  });

  it('leaves no old neon literal in the sources', () => {
    const src = join(__dirname, '../src');
    const offenders = walk(src)
      .filter((file) => /\.(ts|tsx|css)$/.test(file) && !file.includes(`${sep}showcase${sep}`))
      .filter((file) => /#19e6f0|#ff2a4d|#0d1118/i.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the cyan hover rule only reaches interactive elements, so native frames keep their own colour', () => {
    const rule = css.split(/\r?\n/).find((line) => line.includes('--edge: var(--color-cyan)') && line.includes(':hover'));
    expect(rule).toBeDefined();
    expect(rule).toContain(':is(button, input, textarea, select, a):is(.cut, .cut-sm, .cut-top).border');
    expect(rule).toContain(':hover:not(:disabled)');
  });
});
