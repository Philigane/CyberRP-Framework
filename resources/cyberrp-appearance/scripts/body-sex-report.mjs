#!/usr/bin/env node
/**
 * Workstream D — the body sex probe, read from the client log.
 *
 * The spike of workstream D is played in the game: the console command
 * `bodysex` writes its result in the client log, with the lines
 *
 *   CyberRP appearance: body sex — <what happened>
 *
 * This script reads the newest client log of the game installation and prints
 * what the probe saw, so the in-game test can be checked without a human
 * reading the log by eye.
 *
 * Usage:
 *   node resources/cyberrp-appearance/scripts/body-sex-report.mjs [logfile]
 *
 * With no argument the newest `client_*.log` of `C:\Games\CyberMP\resources\mp\logs`
 * is used. The exit code is 0 when the log holds a body sex line, 1 when it
 * holds none (the probe was not played), 2 when the log cannot be read.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LOG_DIR = 'C:\\Games\\CyberMP\\resources\\mp\\logs';
const MARKER = 'body sex';

function newestLog(dir) {
  const files = readdirSync(dir).filter((f) => /^client_.*\.log$/.test(f));
  let best = undefined;
  for (const file of files) {
    const full = join(dir, file);
    const when = statSync(full).mtimeMs;
    if (!best || when > best.when) best = { file, full, when };
  }
  return best;
}

function main(argv) {
  let file;
  if (argv[0]) {
    file = { file: argv[0], full: argv[0] };
  } else {
    const best = newestLog(LOG_DIR);
    if (!best) {
      console.error(`no client log in ${LOG_DIR}`);
      return 2;
    }
    file = best;
  }

  let text;
  try {
    text = readFileSync(file.full, 'utf8');
  } catch (error) {
    console.error(`cannot read ${file.full}: ${String(error)}`);
    return 2;
  }

  const lines = text
    .split(/\r?\n/)
    .filter((line) => line.includes(MARKER))
    .map((line) => line.replace(/^.*CyberRP appearance:\s*/, ''));

  console.log(`log: ${file.file}`);
  if (lines.length === 0) {
    console.log('no body sex line: the probe has not been played in this session');
    return 1;
  }
  for (const line of lines) console.log(`  ${line}`);

  const flips = lines.filter((l) => /->\s*(male|female)\s*\(/.test(l) && !/already is/.test(l));
  console.log(`switches seen: ${flips.length}`);
  for (const flip of flips) console.log(`  ${flip}`);
  return 0;
}

process.exit(main(process.argv.slice(2)));
