import { localClock } from './aggregate.ts';
import type { TimingEvent, ToolSessions, UsageReport, UsageRow } from './schema.ts';

interface ExtraUsage {
  rows: UsageRow[];
  sessions: ToolSessions[];
  models: string[];
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rowOrder(a: UsageRow, b: UsageRow) {
  return compare(a.date, b.date) || compare(a.tool, b.tool) || compare(a.model, b.model);
}

function toolOrder(a: ToolSessions, b: ToolSessions) {
  return compare(a.tool, b.tool);
}

export function collectExtraUsage(timezone: string, from: string, to: string) {
  const local = localClock(timezone);
  const rows = new Map<string, UsageRow>();
  const sessions = new Map<string, Set<string>>();

  function add({ ts, tool, sessionKey, usage }: TimingEvent) {
    if (!usage) return;
    const { date } = local(ts);
    if (date < from || date > to) return;

    const { model, input, output, cacheRead, cacheWrite } = usage;
    const key = [date, tool, model].join('\0');
    const row = rows.get(key);
    if (row) {
      row.input += input;
      row.output += output;
      row.cacheRead += cacheRead;
      row.cacheWrite += cacheWrite;
    } else {
      rows.set(key, { date, tool, model, input, output, cacheRead, cacheWrite, cost: 0 });
    }

    let keys = sessions.get(tool);
    if (!keys) {
      keys = new Set();
      sessions.set(tool, keys);
    }
    keys.add(sessionKey);
  }

  function result(): ExtraUsage {
    const sorted = [...rows.values()].sort(rowOrder);
    return {
      rows: sorted,
      sessions: [...sessions].map(([tool, keys]) => ({ tool, sessions: keys.size })).sort(toolOrder),
      models: [...new Set(sorted.map(row => row.model))].sort(),
    };
  }

  return { add, result };
}

type Usage = Pick<UsageReport, 'rows' | 'sessions' | 'unpricedModels'>;

export function mergeUsage(ccusage: Usage, extra: ExtraUsage): Usage {
  // Either section establishes ownership of the entire tool, across all dates.
  const covered = new Set(ccusage.sessions.map(entry => entry.tool));
  for (const row of ccusage.rows) covered.add(row.tool);
  const appended = extra.rows.filter(row => !covered.has(row.tool));
  const sessions = extra.sessions.filter(entry => !covered.has(entry.tool));
  return {
    rows: [...ccusage.rows, ...appended].sort(rowOrder),
    sessions: [...ccusage.sessions, ...sessions].sort(toolOrder),
    unpricedModels: [...new Set([...ccusage.unpricedModels, ...appended.map(row => row.model)])].sort(),
  };
}
