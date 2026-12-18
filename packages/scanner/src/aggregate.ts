import { SCHEMA_VERSION, type ToolId, type UsageEvent, type UsageReport, type UsageRow } from './schema.js';

const minute = 60_000;
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Options {
  timezone: string;
  from: string;
  to: string;
  generatedAt: string;
  skipped: () => number;
}

interface Span {
  first: number;
  last: number;
  main: boolean;
}

interface ToolState {
  requests: number;
  sessions: Map<string, Map<number, Span>>;
  agents: Set<string>;
}

function localClock(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  let previous: { minute: number; date: string; weekday: number; hour: number; time: string };
  return (ts: number) => {
    const key = Math.floor(ts / minute);
    if (previous?.minute === key) return previous;
    const parts = Object.fromEntries(formatter.formatToParts(ts).map(p => [p.type, p.value]));
    previous = {
      minute: key,
      date: `${parts.year}-${parts.month}-${parts.day}`,
      weekday: weekdays.indexOf(parts.weekday!),
      hour: Number(parts.hour),
      time: `${parts.hour}:${parts.minute}`,
    };
    return previous;
  };
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function rowOrder(a: UsageRow, b: UsageRow) {
  return compare(a.date, b.date) || compare(a.tool, b.tool) ||
    compare(a.model, b.model) || compare(a.tier, b.tier);
}

export async function aggregate(events: AsyncIterable<UsageEvent>, opts: Options): Promise<UsageReport> {
  const { timezone, from, to } = opts;
  const local = localClock(timezone);
  const rows = new Map<string, UsageRow>();
  const tools = new Map<ToolId, ToolState>();
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const slots = new Map<number, number>();
  let latestNight: UsageReport['latestNight'] = null;
  let peakParallel: UsageReport['peakParallel'] = null;
  let peakSlot = Infinity;

  for await (const event of events) {
    const { ts, tool, model, tier, sessionKey, subagent, subagentKey } = event;
    const { date, weekday, hour, time } = local(ts);
    if (date < from || date > to) continue;

    const key = [date, tool, model, tier].join('\0');
    let row = rows.get(key);
    if (!row) {
      row = { date, tool, model, tier, requests: 0, input: 0, cacheRead: 0, cacheWrite: 0, cacheWrite1h: 0, output: 0 };
      rows.set(key, row);
    }
    row.requests++;
    row.input += event.input;
    row.cacheRead += event.cacheRead;
    row.cacheWrite += event.cacheWrite;
    row.cacheWrite1h += event.cacheWrite1h;
    row.output += event.output;
    heat[weekday]![hour]!++;
    if (hour < 6 && (!latestNight || time > latestNight.time ||
        (time === latestNight.time && date < latestNight.date))) {
      latestNight = { time, date };
    }

    let state = tools.get(tool);
    if (!state) {
      state = { requests: 0, sessions: new Map(), agents: new Set() };
      tools.set(tool, state);
    }
    state.requests++;
    if (subagentKey !== null) state.agents.add(subagentKey);
    let session = state.sessions.get(sessionKey);
    if (!session) {
      session = new Map();
      state.sessions.set(sessionKey, session);
    }

    // No gap within one five-minute slot can be cut. Only the two
    // endpoints matter, even if later reads fill an earlier gap.
    const slot = Math.floor(ts / (5 * minute));
    let span = session.get(slot);
    if (!span) {
      span = { first: ts, last: ts, main: false };
      session.set(slot, span);
    }
    span.first = Math.min(span.first, ts);
    span.last = Math.max(span.last, ts);
    let parallel = slots.get(slot) ?? 0;
    if (!subagent && !span.main) {
      span.main = true;
      parallel++;
      if (!peakParallel || parallel > peakParallel.sessions ||
          (parallel === peakParallel.sessions && slot < peakSlot)) {
        peakParallel = { sessions: parallel, date };
        peakSlot = slot;
      }
    }
    slots.set(slot, parallel);
  }

  let subagentRuns = 0;
  let longest = -1;
  let start = Infinity;
  const summaries = [];
  for (const [tool, state] of tools) {
    let sessions = 0;
    subagentRuns += state.agents.size;
    for (const session of state.sessions.values()) {
      const spans = [...session.values()].sort((a, b) => a.first - b.first);
      let duration = 0;
      let end = spans[0]!.first;
      let main = false;
      for (const span of spans) {
        const gap = span.first - end;
        if (gap <= 30 * minute) duration += gap;
        duration += span.last - span.first;
        end = span.last;
        main ||= span.main;
      }
      if (main) sessions++;
      if (duration > longest || (duration === longest && spans[0]!.first < start)) {
        longest = duration;
        start = spans[0]!.first;
      }
    }
    summaries.push({ tool, sessions, requests: state.requests });
  }

  return {
    schema: SCHEMA_VERSION, generatedAt: opts.generatedAt, timezone, range: { from, to },
    rows: [...rows.values()].sort(rowOrder),
    tools: summaries.sort((a, b) => compare(a.tool, b.tool)),
    heat, activeMinutes: slots.size * 5,
    longestSession: longest < 0 ? null : { minutes: Math.round(longest / minute), date: local(start).date },
    peakParallel, subagentRuns, latestNight, skipped: opts.skipped(),
  };
}
