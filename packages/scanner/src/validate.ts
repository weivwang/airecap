import { SCHEMA_VERSION, type Rhythm, type UsageReport, type UsageRow } from './schema.ts';

// Enforce this on the raw request body before decoding JSON.
export const MAX_REPORT_BYTES = 1_000_000;
export type ParseResult = { ok: true; report: UsageReport } | { ok: false; error: string };

export function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:\/\[\]-]{0,79}$/.test(value);
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

export function daysCovered(from: string, to: string): number {
  return 1 + (Date.parse(to) - Date.parse(from)) / 86_400_000;
}

class InvalidField extends Error {}

function fields(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  const label = path || 'report';
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new InvalidField(label + ' is not an object');
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new InvalidField(label + ' is not a plain object');
  }
  const prefix = path ? path + '.' : '';
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'string' && keys.includes(key)) continue;
    if (validId(key) && key.length <= 40) throw new InvalidField('unknown field ' + prefix + key);
    throw new InvalidField('unknown field at ' + label);
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) throw new InvalidField(prefix + key + ' is missing');
  }
  return value as Record<string, unknown>;
}

function array<T>(value: unknown, path: string, max: number,
  parse: (element: unknown, path: string) => T, exact = false): T[] {
  if (!Array.isArray(value) || value.length > max || (exact && value.length !== max)) {
    throw new InvalidField(path + ' is not a valid array');
  }
  const result: T[] = [];
  for (let i = 0; i < value.length; i++) {
    const itemPath = path + '[' + i + ']';
    if (!Object.hasOwn(value, i)) throw new InvalidField(itemPath + ' is missing');
    result.push(parse(value[i], itemPath));
  }
  return result;
}

function integer(value: unknown, path: string, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new InvalidField(path + ' is not a valid integer');
  }
  return value;
}

function id(value: unknown, path: string): string {
  if (!validId(value)) throw new InvalidField(path + ' is not a valid id');
  return value;
}

function date(value: unknown, path: string): string {
  if (!validDate(value)) throw new InvalidField(path + ' is not a valid date');
  return value;
}

function parseRhythm(value: unknown): Rhythm | null {
  if (value === null) return null;
  const rhythm = fields(value, 'rhythm', [
    'heat', 'activeMinutes', 'longestSession', 'peakParallel', 'subagentRuns', 'lateNights',
  ]);
  const heat = array(rhythm.heat, 'rhythm.heat', 7, (day, path) =>
    array(day, path, 24, (hour, key) => integer(hour, key, 1e9), true), true);
  const activeMinutes = integer(rhythm.activeMinutes, 'rhythm.activeMinutes', 527040);

  let longestSession = null;
  if (rhythm.longestSession !== null) {
    const longest = fields(rhythm.longestSession, 'rhythm.longestSession', ['minutes', 'date']);
    longestSession = {
      minutes: integer(longest.minutes, 'rhythm.longestSession.minutes', 527040),
      date: date(longest.date, 'rhythm.longestSession.date'),
    };
  }
  let peakParallel = null;
  if (rhythm.peakParallel !== null) {
    const peak = fields(rhythm.peakParallel, 'rhythm.peakParallel', ['sessions', 'date']);
    peakParallel = {
      sessions: integer(peak.sessions, 'rhythm.peakParallel.sessions', 1e7),
      date: date(peak.date, 'rhythm.peakParallel.date'),
    };
  }
  return {
    heat, activeMinutes, longestSession, peakParallel,
    subagentRuns: integer(rhythm.subagentRuns, 'rhythm.subagentRuns', 1e9),
    lateNights: integer(rhythm.lateNights, 'rhythm.lateNights', 366),
  };
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function parse(input: unknown): UsageReport {
  const data = fields(input, '', [
    'schema', 'generatedAt', 'timezone', 'range', 'rows', 'sessions', 'unpricedModels', 'rhythm', 'skipped',
  ]);
  if (data.schema !== SCHEMA_VERSION) throw new InvalidField('schema is not supported');
  const { generatedAt, timezone } = data;
  if (typeof generatedAt !== 'string' || generatedAt.length > 40 || !Number.isFinite(Date.parse(generatedAt))) {
    throw new InvalidField('generatedAt is not a valid timestamp');
  }
  if (typeof timezone !== 'string' || timezone.length > 64) throw new InvalidField('timezone is invalid');
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new InvalidField('timezone is invalid');
  }

  const range = fields(data.range, 'range', ['from', 'to']);
  const from = date(range.from, 'range.from');
  const to = date(range.to, 'range.to');
  if (from > to || daysCovered(from, to) > 366) throw new InvalidField('range is invalid');

  const rowKeys = new Set<string>();
  const rows = array(data.rows, 'rows', 20_000, (value, path): UsageRow => {
    const row = fields(value, path, [
      'date', 'tool', 'model', 'input', 'output', 'cacheRead', 'cacheWrite', 'cost',
    ]);
    const day = date(row.date, path + '.date');
    if (day < from || day > to) throw new InvalidField(path + '.date is outside the range');
    const tool = id(row.tool, path + '.tool');
    const model = id(row.model, path + '.model');
    const key = [day, tool, model].join('\0');
    if (rowKeys.has(key)) throw new InvalidField(path + ' is a duplicate row');
    rowKeys.add(key);
    const input = integer(row.input, path + '.input', 1e15);
    const output = integer(row.output, path + '.output', 1e15);
    const cacheRead = integer(row.cacheRead, path + '.cacheRead', 1e15);
    const cacheWrite = integer(row.cacheWrite, path + '.cacheWrite', 1e15);
    const cost = row.cost;
    if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0 || cost > 1e9) {
      throw new InvalidField(path + '.cost is invalid');
    }
    return { date: day, tool, model, input, output, cacheRead, cacheWrite, cost };
  });

  const tools = new Set<string>();
  const sessions = array(data.sessions, 'sessions', 100, (value, path) => {
    const entry = fields(value, path, ['tool', 'sessions']);
    const tool = id(entry.tool, path + '.tool');
    if (tools.has(tool)) throw new InvalidField(path + '.tool is a duplicate');
    tools.add(tool);
    return { tool, sessions: integer(entry.sessions, path + '.sessions', 1e7) };
  });
  const models = array(data.unpricedModels, 'unpricedModels', 500, id);
  return {
    schema: SCHEMA_VERSION, generatedAt, timezone, range: { from, to },
    rows: rows.sort((a, b) => compare(a.date, b.date) || compare(a.tool, b.tool) || compare(a.model, b.model)),
    sessions: sessions.sort((a, b) => compare(a.tool, b.tool)),
    unpricedModels: [...new Set(models)].sort(),
    rhythm: parseRhythm(data.rhythm),
    skipped: integer(data.skipped, 'skipped', 1e12),
  };
}

export function parseReport(input: unknown): ParseResult {
  try {
    return { ok: true, report: parse(input) };
  } catch (error) {
    return { ok: false, error: error instanceof InvalidField ? error.message : 'report is invalid' };
  }
}
