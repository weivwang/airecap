import type { Rhythm, TimingEvent, ToolId } from './schema.ts';

const minute = 60_000;
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Options {
  timezone: string;
  from: string;
  to: string;
}

interface Span {
  first: number;
  last: number;
  /** The conversation itself answered in this slot. */
  main: boolean;
  /** The sub-agents of the conversation that answered in this slot; '' is one the log does not name. */
  agents?: Set<string>;
}

interface ToolState {
  sessions: Map<string, Map<number, Span>>;
  agents: Set<string>;
}

export function localClock(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
    hour: '2-digit', hourCycle: 'h23',
  });
  let previous: { minute: number; date: string; weekday: number; hour: number };
  return (ts: number) => {
    const key = Math.floor(ts / minute);
    if (previous?.minute === key) return previous;
    const parts = Object.fromEntries(formatter.formatToParts(ts).map(p => [p.type, p.value]));
    previous = {
      minute: key,
      date: `${parts.year}-${parts.month}-${parts.day}`,
      weekday: weekdays.indexOf(parts.weekday!),
      hour: Number(parts.hour),
    };
    return previous;
  };
}

export async function aggregateRhythm(
  events: AsyncIterable<TimingEvent>, opts: Options,
): Promise<Rhythm | null> {
  const { timezone, from, to } = opts;
  const local = localClock(timezone);
  const tools = new Map<ToolId, ToolState>();
  const heat = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const slots = new Map<number, number>();
  const nights = new Set<string>();
  let peakParallel: Rhythm['peakParallel'] = null;
  let peakSlot = Infinity;

  for await (const event of events) {
    const { ts, tool, sessionKey, subagent, subagentKey } = event;
    const { date, weekday, hour } = local(ts);
    if (date < from || date > to) continue;

    heat[weekday]![hour]!++;
    if (hour < 5) nights.add(date);

    let state = tools.get(tool);
    if (!state) {
      state = { sessions: new Map(), agents: new Set() };
      tools.set(tool, state);
    }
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
    // Everyone at work in the slot counts once: each conversation, and each sub-agent it spawned.
    let parallel = slots.get(slot) ?? 0;
    const worker = subagentKey ?? '';
    if (subagent ? !span.agents?.has(worker) : !span.main) {
      if (subagent) (span.agents ??= new Set()).add(worker);
      else span.main = true;
      parallel++;
      if (!peakParallel || parallel > peakParallel.sessions ||
          (parallel === peakParallel.sessions && slot < peakSlot)) {
        peakParallel = { sessions: parallel, date };
        peakSlot = slot;
      }
    }
    slots.set(slot, parallel);
  }

  if (!slots.size) return null;

  let subagentRuns = 0;
  let longest = -1;
  let start = Infinity;
  for (const state of tools.values()) {
    subagentRuns += state.agents.size;
    for (const session of state.sessions.values()) {
      const spans = [...session.values()].sort((a, b) => a.first - b.first);
      let duration = 0;
      let end = spans[0]!.first;
      for (const span of spans) {
        const gap = span.first - end;
        if (gap <= 30 * minute) duration += gap;
        duration += span.last - span.first;
        end = span.last;
      }
      if (duration > longest || (duration === longest && spans[0]!.first < start)) {
        longest = duration;
        start = spans[0]!.first;
      }
    }
  }

  return {
    heat, activeMinutes: slots.size * 5,
    longestSession: { minutes: Math.round(longest / minute), date: local(start).date },
    peakParallel, subagentRuns, lateNights: nights.size,
  };
}
