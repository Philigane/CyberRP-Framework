/**
 * Reporter of the garment chain of workstream B.
 *
 * It reads the most recent client log of the game and tells, separately:
 *   1. the catalog check ("all N records are known to the game"), with N;
 *   2. the click and the try-on decision of every tested area;
 *   3. the result of every click ("the garment is on V") and the expected worn state;
 *   4. the restore of the selected choice after a reconnection.
 *
 * Exit codes: 0 = every check passed, 1 = a check is contradicted by the log,
 *             2 = the evidence is incomplete (nothing can be concluded).
 *
 * Usage:
 *   node resources/cyberrp-appearance/scripts/src/report-client-log.ts
 *   node resources/cyberrp-appearance/scripts/src/report-client-log.ts --log <file>
 *   node resources/cyberrp-appearance/scripts/src/report-client-log.ts --log-dir <dir> --all --json
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { parseGarmentLog, type GarmentLogReport, type LogDocument } from './garment-log-report.ts';

const DEFAULT_LOG_DIR = 'C:/Games/CyberMP/resources/mp/logs';

interface Options {
  logFile: string | null;
  logDir: string;
  all: boolean;
  json: boolean;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    logFile: null,
    logDir: process.env.CYBERMP_CLIENT_LOG_DIR ?? DEFAULT_LOG_DIR,
    all: false,
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--log' && argv[index + 1]) {
      options.logFile = argv[index + 1];
      index += 1;
    } else if (arg === '--log-dir' && argv[index + 1]) {
      options.logDir = argv[index + 1];
      index += 1;
    } else if (arg === '--all') {
      options.all = true;
    } else if (arg === '--json') {
      options.json = true;
    }
  }
  return options;
}

function clientLogs(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => /^client_.*\.log$/.test(name))
      .map((name) => join(dir, name))
      .sort((left, right) => statSync(left).mtimeMs - statSync(right).mtimeMs);
  } catch {
    return [];
  }
}

function documentsOf(options: Options): LogDocument[] {
  if (options.logFile) {
    return [{ name: options.logFile, text: readFileSync(options.logFile, 'utf8') }];
  }
  const logs = clientLogs(options.logDir);
  const chosen = options.all ? logs : logs.slice(-1);
  return chosen.map((file) => ({ name: file, text: readFileSync(file, 'utf8') }));
}

function statusWord(status: string): string {
  if (status === 'pass') return 'PASS';
  if (status === 'fail') return 'FAIL';
  return 'MISSING';
}

function printReport(report: GarmentLogReport, documents: LogDocument[]): void {
  console.log('== client log report (workstream B: garment equip) ==');
  for (const document of documents) console.log(`log: ${document.name}`);
  console.log(`lines: ${report.lineCount}, sessions (segments): ${report.segments.length}`);
  console.log('');

  console.log(`[1] catalog check: ${statusWord(report.catalog.status)}`);
  console.log(
    `    known records: ${report.catalog.knownCount ?? 'unknown'}, total: ${report.catalog.total ?? 'unknown'}, unknown: ${report.catalog.unknownCount ?? 'unknown'}`,
  );
  if (report.catalog.unknownRecords.length > 0)
    console.log(`    unknown records: ${report.catalog.unknownRecords.join(', ')}`);
  for (const evidence of report.catalog.evidence)
    console.log(`    line ${evidence.line}: ${evidence.text.trim()}`);
  console.log('');

  console.log(`[2] click and try-on decision per area: ${report.areas.length} area(s)`);
  if (report.areas.length === 0) console.log('    no click in the log');
  for (const area of report.areas) {
    console.log(
      `    ${area.area}: ${statusWord(area.status)} - ${area.clicks.length} click(s), ${area.tryOns.length} try-on decision(s)`,
    );
    for (const note of area.notes) console.log(`        ${note}`);
    for (const click of area.clicks)
      console.log(`        click ${click.record} at line ${click.line} (${click.sources.join('+')})`);
    for (const tryOn of area.tryOns)
      console.log(`        try-on ${tryOn.record} at line ${tryOn.line}: ${tryOn.kind} (${tryOn.detail})`);
  }
  console.log('');

  console.log('[3] result of every click: "the garment is on V" and the expected worn state');
  if (report.worn.length === 0) console.log('    no click to check');
  for (const item of report.worn) {
    console.log(
      `    ${item.record} (${item.area ?? 'unknown area'}, line ${item.clickLine}): ${statusWord(item.status)} - onV=${String(item.onV)}, wornAfterWait=${String(item.wornAfterWait)}, equippedInState=${String(item.equippedInState)}`,
    );
  }
  console.log('');

  console.log(`[4] restore after a reconnection: ${statusWord(report.restore.status)}`);
  console.log(
    `    records clicked: ${report.restore.records.join(', ') || 'none'}, restored: ${report.restore.restored.join(', ') || 'none'}, sessions after the click: ${report.restore.segmentsAfter}`,
  );
  for (const note of report.restore.notes) console.log(`    ${note}`);
  for (const evidence of report.restore.evidence)
    console.log(`    line ${evidence.line}: ${evidence.text}`);
  console.log('');

  if (report.problems.length > 0) {
    console.log('problems:');
    for (const problem of report.problems) console.log(`  - ${problem}`);
    console.log('');
  }

  console.log('limits of this report:');
  for (const limitation of report.limitations) console.log(`  - ${limitation}`);
  console.log('');
  console.log(`exit code: ${report.exitCode}`);
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  let documents: LogDocument[];
  try {
    documents = documentsOf(options);
  } catch (error) {
    console.error(`the client log could not be read: ${String(error)}`);
    process.exitCode = 2;
    return;
  }
  if (documents.length === 0) {
    console.error(
      `no client log found in ${options.logDir}; the game was maybe never launched (the log is written by the game client).`,
    );
    process.exitCode = 2;
    return;
  }
  const report = parseGarmentLog(documents);
  if (options.json) console.log(JSON.stringify(report, null, 2));
  else printReport(report, documents);
  process.exitCode = report.exitCode;
}

main();
