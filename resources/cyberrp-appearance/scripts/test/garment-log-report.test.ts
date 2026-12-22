import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { parseGarmentLogText } from '../src/garment-log-report.ts';

const here = dirname(fileURLToPath(import.meta.url));

function fixture(name: string): string {
  return readFileSync(join(here, 'fixtures', name), 'utf8');
}

test('a complete session passes every check', () => {
  const report = parseGarmentLogText(fixture('session-complete.txt'), 'session-complete.txt');

  assert.equal(report.exitCode, 0);
  assert.equal(report.catalog.status, 'pass');
  assert.equal(report.catalog.knownCount, 74);
  assert.equal(report.catalog.total, 74);
  assert.deepEqual(report.catalog.unknownRecords, []);

  assert.equal(report.areas.length, 1);
  assert.equal(report.areas[0].area, 'outer_chest');
  assert.equal(report.areas[0].status, 'pass');
  assert.equal(report.areas[0].clicks.length, 1);
  assert.equal(report.areas[0].tryOns.length, 1);

  assert.equal(report.worn.length, 1);
  assert.equal(report.worn[0].status, 'pass');
  assert.equal(report.worn[0].onV, true);
  assert.equal(report.worn[0].equippedInState, true);

  assert.equal(report.restore.status, 'pass');
  assert.deepEqual(report.restore.restored, ['Items.Q000_StreetKid_TShirt']);
  assert.equal(report.restore.segmentsAfter, 1);
  assert.deepEqual(report.problems, []);
});

test('an unknown record and a garment that is not on V fail the report', () => {
  const report = parseGarmentLogText(fixture('session-unknown-record.txt'), 'session-unknown-record.txt');

  assert.equal(report.exitCode, 1);
  assert.equal(report.catalog.status, 'fail');
  assert.equal(report.catalog.unknownCount, 1);
  assert.equal(report.catalog.total, 74);
  assert.deepEqual(report.catalog.unknownRecords, ['Items.Undershirt_01_old_01']);

  assert.equal(report.worn[0].status, 'fail');
  assert.equal(report.worn[0].onV, false);
  assert.equal(report.worn[0].equippedInState, false);
  assert.ok(report.problems.some((problem) => problem.includes('unknown record')));
});

test('a click without a try-on decision and without a worn state stays undecided', () => {
  const report = parseGarmentLogText(fixture('session-partial.txt'), 'session-partial.txt');

  assert.equal(report.exitCode, 2);
  assert.equal(report.catalog.status, 'pass');
  assert.equal(report.areas[0].status, 'missing');
  assert.equal(report.worn[0].status, 'missing');
  assert.equal(report.worn[0].onV, null);
  assert.equal(report.restore.status, 'missing');
});

test('a click alone never proves that the garment changed', () => {
  const text = [
    '[18:52:54] [INFO] [cyberrp-appearance] CyberRP appearance: garment catalog checked, all 74 records are known to the game',
    '[18:55:02] [appearance] ui click on Items.Q000_StreetKid_TShirt in area outer_chest',
  ].join('\n');

  const report = parseGarmentLogText(text, 'click-only.log');

  assert.equal(report.exitCode, 2);
  assert.equal(report.worn[0].status, 'missing');
  assert.equal(report.worn[0].onV, null);
  assert.equal(report.worn[0].equippedInState, null);
});

test('a restore is never deduced from the click of the same segment', () => {
  const text = [
    '[18:52:54] [INFO] [cyberrp-appearance] CyberRP appearance: garment catalog checked, all 74 records are known to the game',
    '[18:55:02] [appearance] ui click on Items.Q000_StreetKid_TShirt in area outer_chest',
    '[18:55:02] [INFO] [cyberrp-appearance] CyberRP appearance: dressing V: try on Items.Q000_StreetKid_TShirt replaces the area outer_chest',
    '[18:55:03] [INFO] [cyberrp-appearance] CyberRP appearance: wearing Items.Q000_StreetKid_TShirt: the garment is on V',
    '[18:55:03] [INFO] [cyberrp-appearance] CyberRP appearance: wardrobe state sent, 74 garments, selected [Items.Q000_StreetKid_TShirt], equipped [Items.Q000_StreetKid_TShirt]',
  ].join('\n');

  const report = parseGarmentLogText(text, 'no-reconnect.log');

  assert.equal(report.worn[0].status, 'pass');
  assert.equal(report.restore.status, 'missing');
  assert.equal(report.restore.segmentsAfter, 0);
  assert.equal(report.exitCode, 2);
});

test('the parser is pure: the same text always gives the same report', () => {
  const text = fixture('session-complete.txt');
  const first = parseGarmentLogText(text, 'session-complete.txt');
  const second = parseGarmentLogText(text, 'session-complete.txt');

  assert.deepEqual(first, second);
});

test('a log without any trace of the chain concludes nothing', () => {
  const report = parseGarmentLogText('[18:52:54] [INFO] [server] nothing to see here', 'empty.log');

  assert.equal(report.exitCode, 2);
  assert.equal(report.catalog.status, 'missing');
  assert.equal(report.clicks.length, 0);
  assert.ok(report.problems.some((problem) => problem.includes('no trace')));
});
