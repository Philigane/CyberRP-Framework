/**
 * Pure parser of a CyberMP client log for the garment chain of workstream B.
 *
 * No file system, no clock: the same text always gives the same report, so the
 * fixtures under `test/fixtures` lock the behaviour of the reporter.
 *
 * Rules of evidence (the reporter never guesses):
 *  - a click is a click, it is NOT a change: a change needs the "garment is on V"
 *    line and the record in the worn list of a state sent after the click;
 *  - a restore is a restore, it is NOT a click: it needs a trace in a segment
 *    that comes AFTER the segment of the click (a reconnection marker).
 */

export type CheckStatus = 'pass' | 'fail' | 'missing';

export interface Evidence {
  line: number;
  text: string;
}

export interface LogDocument {
  name: string;
  text: string;
}

export interface CatalogReport {
  status: CheckStatus;
  /** N of "all N records are known to the game". */
  knownCount: number | null;
  /** N of "X of N records are unknown to the game". */
  total: number | null;
  unknownCount: number | null;
  unknownRecords: string[];
  evidence: Evidence[];
}

export interface ClickReport {
  record: string;
  area: string;
  line: number;
  file: string;
  /** "browser" = the DOM click, "client" = the RPC received by the game client. */
  sources: ('browser' | 'client')[];
  evidence: Evidence[];
}

export interface TryOnReport {
  record: string;
  area: string | null;
  line: number;
  kind: 'apply' | 'ignored' | 'failed';
  detail: string;
  evidence: Evidence[];
}

export interface AreaReport {
  area: string;
  clicks: ClickReport[];
  tryOns: TryOnReport[];
  status: CheckStatus;
  notes: string[];
}

export interface WornReport {
  record: string;
  area: string | null;
  clickLine: number;
  /** the "the garment is on V" line, null when it was never written. */
  onV: boolean | null;
  /** the "worn after the wait=true" line of the equip loop. */
  wornAfterWait: boolean | null;
  /** the record in the "equipped [...]" list of a state sent after the click. */
  equippedInState: boolean | null;
  expected: 'worn';
  status: CheckStatus;
  evidence: Evidence[];
}

export interface RestoreReport {
  status: CheckStatus;
  /** the records that were clicked. */
  records: string[];
  /** the records with a restore trace after the click. */
  restored: string[];
  /** the segments that come after the segment of the click. */
  segmentsAfter: number;
  evidence: Evidence[];
  notes: string[];
}

export interface SegmentReport {
  index: number;
  file: string;
  startLine: number;
  endLine: number;
}

export interface GarmentLogReport {
  file: string | null;
  lineCount: number;
  segments: SegmentReport[];
  catalog: CatalogReport;
  areas: AreaReport[];
  clicks: ClickReport[];
  worn: WornReport[];
  restore: RestoreReport;
  problems: string[];
  limitations: string[];
  exitCode: 0 | 1 | 2;
}

const RE = {
  catalogAll: /garment catalog checked, all (\d+) records are known to the game/,
  catalogUnknown: /garment catalog checked, (\d+) of (\d+) records are unknown to the game:\s*(.*)$/,
  browserClick: /\[appearance\] ui click on (\S+) in area (\S+)/,
  clientChoose: /rpc ui\.choose received, record (\S+) in area (\S+)/,
  clientTryOnRpc: /rpc ui\.tryOn received, record (\S+)/,
  dressTryOn: /dressing V: try on (\S+) replaces the area (\S+)/,
  tryOnIgnored: /try on (\S+) ignored,\s*(.*)$/,
  wearingOn: /wearing (\S+): the garment is on V/,
  wearingNotOn: /wearing (\S+): the garment is NOT on V/,
  equipTry: /\[equip\] (\S+): try \d+\/\d+, equip asked=(\S+?), worn after the wait=(\S+)$/,
  stateSent: /wardrobe state sent, \d+ garments, selected \[(.*?)\], equipped \[(.*?)\]/,
  wornState: /\[wardrobe\] worn state of (\S+): area holds \[(.*?)\], game name "(.*?)" -> (\S+)$/,
  watchArmed: /equipment watch armed on \d+ records, worn now \[(.*?)\]/,
  restoreStarted: /restore started/,
  notWornAfterRestore: /garment (\S+) is not worn after the restore/,
};

interface RawLine {
  line: number;
  file: string;
  text: string;
}

interface StateEvent {
  line: number;
  file: string;
  equipped: string[];
}

interface WatchEvent {
  line: number;
  file: string;
  worn: string[];
}

interface WornStateEvent {
  line: number;
  file: string;
  record: string;
  worn: boolean;
}

interface RestoreNegative {
  line: number;
  file: string;
  record: string;
}

function list(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function splitLines(documents: LogDocument[]): { lines: RawLine[]; fileOf: Map<number, string> } {
  const lines: RawLine[] = [];
  let counter = 0;
  for (const document of documents) {
    for (const text of document.text.split(/\r?\n/)) {
      counter += 1;
      lines.push({ line: counter, file: document.name, text });
    }
  }
  const fileOf = new Map<number, string>();
  for (const raw of lines) fileOf.set(raw.line, raw.file);
  return { lines, fileOf };
}

/** The segments are the game sessions: a new one starts on the catalog check of the boot. */
function segmentLines(lines: RawLine[]): SegmentReport[] {
  const segments: SegmentReport[] = [];
  let current: SegmentReport | null = null;
  for (const raw of lines) {
    const isBoundary = RE.catalogAll.test(raw.text) || RE.catalogUnknown.test(raw.text);
    if (isBoundary || current === null) {
      current = {
        index: segments.length,
        file: raw.file,
        startLine: raw.line,
        endLine: raw.line,
      };
      segments.push(current);
    } else {
      current.endLine = raw.line;
    }
  }
  return segments;
}

function segmentOf(segments: SegmentReport[], line: number): number {
  for (const segment of segments) {
    if (line >= segment.startLine && line <= segment.endLine) return segment.index;
  }
  return segments.length > 0 ? segments[segments.length - 1].index : 0;
}

export function parseGarmentLog(documents: LogDocument[]): GarmentLogReport {
  const { lines } = splitLines(documents);
  const segments = segmentLines(lines);

  const catalog: CatalogReport = {
    status: 'missing',
    knownCount: null,
    total: null,
    unknownCount: null,
    unknownRecords: [],
    evidence: [],
  };

  const clicks: ClickReport[] = [];
  const tryOns: TryOnReport[] = [];
  const states: StateEvent[] = [];
  const watches: WatchEvent[] = [];
  const wornStates: WornStateEvent[] = [];
  const restoreNegatives: RestoreNegative[] = [];
  const wearingLines: { line: number; record: string; on: boolean }[] = [];
  const equipLines: { line: number; record: string; worn: boolean }[] = [];

  for (const raw of lines) {
    const text = raw.text;
    if (text.length === 0) continue;

    const all = RE.catalogAll.exec(text);
    if (all) {
      catalog.evidence.push({ line: raw.line, text });
      catalog.knownCount = Number(all[1]);
      catalog.total = catalog.total ?? Number(all[1]);
      continue;
    }
    const unknown = RE.catalogUnknown.exec(text);
    if (unknown) {
      catalog.evidence.push({ line: raw.line, text });
      catalog.unknownCount = Number(unknown[1]);
      catalog.total = Number(unknown[2]);
      catalog.unknownRecords = list(unknown[3] ?? '');
      continue;
    }

    const browserClick = RE.browserClick.exec(text);
    if (browserClick) {
      clicks.push({
        record: browserClick[1],
        area: browserClick[2],
        line: raw.line,
        file: raw.file,
        sources: ['browser'],
        evidence: [{ line: raw.line, text }],
      });
      continue;
    }
    const clientChoose = RE.clientChoose.exec(text);
    if (clientChoose) {
      const existing = clicks.find(
        (click) =>
          click.record === clientChoose[1] &&
          click.area === clientChoose[2] &&
          raw.line - click.line <= 10 &&
          !click.sources.includes('client'),
      );
      if (existing) {
        existing.sources.push('client');
        existing.evidence.push({ line: raw.line, text });
      } else {
        clicks.push({
          record: clientChoose[1],
          area: clientChoose[2],
          line: raw.line,
          file: raw.file,
          sources: ['client'],
          evidence: [{ line: raw.line, text }],
        });
      }
      continue;
    }

    const dressTryOn = RE.dressTryOn.exec(text);
    if (dressTryOn) {
      tryOns.push({
        record: dressTryOn[1],
        area: dressTryOn[2],
        line: raw.line,
        kind: 'apply',
        detail: 'the record replaces the area',
        evidence: [{ line: raw.line, text }],
      });
      continue;
    }
    const ignored = RE.tryOnIgnored.exec(text);
    if (ignored) {
      tryOns.push({
        record: ignored[1],
        area: null,
        line: raw.line,
        kind: 'ignored',
        detail: ignored[2] ?? '',
        evidence: [{ line: raw.line, text }],
      });
      continue;
    }

    const on = RE.wearingOn.exec(text);
    if (on) {
      wearingLines.push({ line: raw.line, record: on[1], on: true });
      continue;
    }
    const notOn = RE.wearingNotOn.exec(text);
    if (notOn) {
      wearingLines.push({ line: raw.line, record: notOn[1], on: false });
      continue;
    }
    const equip = RE.equipTry.exec(text);
    if (equip) {
      equipLines.push({ line: raw.line, record: equip[1], worn: equip[3] === 'true' });
      continue;
    }
    const state = RE.stateSent.exec(text);
    if (state) {
      states.push({ line: raw.line, file: raw.file, equipped: list(state[2] ?? '') });
      continue;
    }
    const watch = RE.watchArmed.exec(text);
    if (watch) {
      watches.push({ line: raw.line, file: raw.file, worn: list(watch[1] ?? '') });
      continue;
    }
    const wornState = RE.wornState.exec(text);
    if (wornState) {
      wornStates.push({
        line: raw.line,
        file: raw.file,
        record: wornState[1],
        worn: wornState[4] === 'true',
      });
      continue;
    }
    const negative = RE.notWornAfterRestore.exec(text);
    if (negative) {
      restoreNegatives.push({ line: raw.line, file: raw.file, record: negative[1] });
    }
  }

  // (1) the catalog
  if (catalog.unknownCount !== null && catalog.unknownCount > 0) catalog.status = 'fail';
  else if (catalog.knownCount !== null) catalog.status = 'pass';

  // (2) one click and one try-on decision per tested area
  const areas: AreaReport[] = [];
  const areaNames = [...new Set(clicks.map((click) => click.area))].sort();
  for (const area of areaNames) {
    const areaClicks = clicks.filter((click) => click.area === area);
    const areaTryOns = tryOns.filter(
      (tryOn) => tryOn.area === area || (tryOn.area === null && tryOn.record === areaClicks[0]?.record),
    );
    const notes: string[] = [];
    let status: CheckStatus;
    if (areaClicks.length === 0) {
      status = 'missing';
      notes.push('no click in this area');
    } else if (areaTryOns.length === 0) {
      status = 'missing';
      notes.push('the click left no try-on decision');
    } else if (!areaTryOns.some((tryOn) => tryOn.kind === 'apply')) {
      status = 'fail';
      notes.push('every try-on of this area was ignored or failed');
    } else {
      status = 'pass';
    }
    areas.push({ area, clicks: areaClicks, tryOns: areaTryOns, status, notes });
  }

  // (3) after every click: "the garment is on V" and the expected worn state
  const worn: WornReport[] = [];
  for (const click of clicks) {
    const after = (event: { line: number }) => event.line > click.line;
    const wearing = wearingLines.filter((event) => after(event) && event.record === click.record);
    const equip = equipLines.filter((event) => after(event) && event.record === click.record);
    const nextStates = states.filter((event) => after(event) && event.line <= (nextClickLine(clicks, click.line) ?? Infinity));
    const onV = wearing.length > 0 ? wearing[wearing.length - 1].on : null;
    const wornAfterWait = equip.length > 0 ? equip[equip.length - 1].worn : null;
    const equippedInState =
      nextStates.length === 0
        ? null
        : nextStates.some((state) => state.equipped.includes(click.record));
    const evidence: Evidence[] = [
      ...wearing.map((event) => ({ line: event.line, text: 'the garment is on V' })),
      ...equip.map((event) => ({ line: event.line, text: `worn after the wait=${event.worn}` })),
    ];
    let status: CheckStatus;
    if (onV === false || equippedInState === false) status = 'fail';
    else if (onV === true && equippedInState === true) status = 'pass';
    else status = 'missing';
    worn.push({
      record: click.record,
      area: click.area,
      clickLine: click.line,
      onV,
      wornAfterWait,
      equippedInState,
      expected: 'worn',
      status,
      evidence,
    });
  }

  // (4) the restore, only from a trace that comes after the click
  const restore: RestoreReport = {
    status: 'missing',
    records: clicks.map((click) => click.record),
    restored: [],
    segmentsAfter: 0,
    evidence: [],
    notes: [],
  };
  if (clicks.length > 0) {
    const lastClickSegment = segmentOf(segments, clicks[clicks.length - 1].line);
    const afterSegments = segments.filter((segment) => segment.index > lastClickSegment);
    restore.segmentsAfter = afterSegments.length;
    for (const click of clicks) {
      const clickSegment = segmentOf(segments, click.line);
      const negatives = restoreNegatives.filter(
        (event) => event.record === click.record && segmentOf(segments, event.line) > clickSegment,
      );
      const positives: Evidence[] = [];
      for (const watch of watches) {
        if (segmentOf(segments, watch.line) > clickSegment && watch.worn.includes(click.record)) {
          positives.push({ line: watch.line, text: 'equipment watch armed, the record is worn' });
        }
      }
      for (const state of states) {
        if (segmentOf(segments, state.line) > clickSegment && state.equipped.includes(click.record)) {
          positives.push({ line: state.line, text: 'the state sent after the click holds the record as equipped' });
        }
      }
      for (const event of wornStates) {
        if (event.record === click.record && event.worn && segmentOf(segments, event.line) > clickSegment) {
          positives.push({ line: event.line, text: 'the worn state of the record is true' });
        }
      }
      if (negatives.length > 0) {
        restore.evidence.push({
          line: negatives[0].line,
          text: `the record is not worn after the restore: ${negatives[0].record}`,
        });
        restore.notes.push(`${click.record}: the restore says the record is not worn`);
      } else if (positives.length > 0) {
        restore.restored.push(click.record);
        restore.evidence.push(positives[0]);
      } else {
        restore.notes.push(`${click.record}: no restore trace after the click`);
      }
    }
    if (restore.notes.some((note) => note.includes('not worn'))) restore.status = 'fail';
    else if (restore.restored.length === restore.records.length && restore.records.length > 0)
      restore.status = 'pass';
    else restore.status = 'missing';
  }

  const problems: string[] = [];
  if (catalog.status === 'fail') {
    problems.push(
      `the catalog check reports ${catalog.unknownCount} unknown record(s) of ${catalog.total}: ${catalog.unknownRecords.join(', ')}`,
    );
  }
  if (catalog.status === 'missing') problems.push('no catalog check line in the log');
  for (const area of areas) {
    if (area.status !== 'pass') {
      problems.push(`area ${area.area}: ${area.notes.join('; ')}`);
    }
  }
  for (const item of worn) {
    if (item.status !== 'pass') {
      problems.push(
        `after the click on ${item.record} (line ${item.clickLine}): onV=${String(item.onV)}, equippedInState=${String(item.equippedInState)}`,
      );
    }
  }
  if (restore.status !== 'pass' && clicks.length > 0) {
    problems.push(`restore: ${restore.notes.join('; ') || 'no trace after the click'}`);
  }

  const statuses: CheckStatus[] = [
    catalog.status,
    ...areas.map((area) => area.status),
    ...worn.map((item) => item.status),
    ...(clicks.length > 0 ? [restore.status] : []),
  ];
  let exitCode: 0 | 1 | 2;
  if (statuses.includes('fail')) exitCode = 1;
  else if (statuses.every((status) => status === 'pass')) exitCode = 0;
  else exitCode = 2;

  if (clicks.length === 0 && catalog.status === 'missing' && states.length === 0) {
    exitCode = 2;
    problems.push('no trace of the garment chain in this log');
  }

  const limitations = [
    'a click is never taken for a change: a change needs the "the garment is on V" line and the record in the worn list of a state sent after the click',
    'a restore is never deduced from a click: it needs a trace in a segment after the segment of the click',
    'the area of a click comes from the log itself (browser click or "rpc ui.choose received"), an area without any click is never checked',
    'the browser lines ([appearance] ...) only reach the client log when the CEF console is forwarded; when they are missing, the RPC line is used as the click trace',
    'the segments are the game sessions (a session starts on the catalog check); a reconnection that does not boot the client again cannot be seen',
  ];

  return {
    file: documents.length === 1 ? documents[0].name : null,
    lineCount: lines.length,
    segments,
    catalog,
    areas,
    clicks,
    worn,
    restore,
    problems,
    limitations,
    exitCode,
  };
}

function nextClickLine(clicks: ClickReport[], line: number): number | null {
  const next = clicks.find((click) => click.line > line);
  return next ? next.line : null;
}

export function parseGarmentLogText(text: string, name: string): GarmentLogReport {
  return parseGarmentLog([{ name, text }]);
}
