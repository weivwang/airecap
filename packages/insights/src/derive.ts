import type { Rhythm, ToolId, UsageReport } from '../../scanner/src/schema.ts';

export interface ToolShare {
  tool: ToolId;
  cost: number;
  tokens: number;
  sessions: number;
  /** Share of total cost, 0..1 (share of tokens when nothing could be priced). */
  share: number;
}

export interface DayPoint {
  date: string;
  total: number;
  /** Cost per tool on that day (tokens when nothing could be priced), in the order of `Insights.tools`. */
  byTool: number[];
}

/** Everything the report pages and the share card show, derived from one scan. */
export interface Insights {
  year: number;
  totalTokens: number;
  /** List-price API cost in USD. */
  totalCost: number;
  /**
   * False when no tool in the report has a list price (only tools read by our own readers).
   * Shares, daily points and the busiest day are then measured in tokens instead of dollars.
   */
  priced: boolean;
  sessions: number;
  /** Largest share first. */
  tools: ToolShare[];
  topModels: { model: string; cost: number; tokens: number }[];
  /** Share of all tokens that were cache reads, 0..1. */
  cacheReadShare: number;
  /** One point per calendar day from the first active day to the last, gaps filled with zero. */
  daily: DayPoint[];
  activeDays: number;
  /** Calendar months with any usage; what a monthly subscription was paid for. */
  activeMonths: number;
  busiestDay: { date: string; cost: number } | null;
  /** Longest run of consecutive active days. */
  streak: { days: number; from: string; to: string } | null;
  /** Null when the scan found no response timing. */
  rhythm:
    | (Rhythm & {
        /** Local hour (0-23) with the most responses. */
        peakHour: number;
        /** Share of responses between 00:00 and 05:59, 0..1. */
        nightShare: number;
        /** Share of responses on Saturday and Sunday, 0..1. */
        weekendShare: number;
      })
    | null;
}

const DAY_MS = 86_400_000;

function nextDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
}

function deriveRhythm(rhythm: Rhythm | null): Insights['rhythm'] {
  if (!rhythm) return null;
  let responses = 0;
  let night = 0;
  let weekend = 0;
  const perHour = new Array<number>(24).fill(0);
  rhythm.heat.forEach((row, weekday) => {
    row.forEach((n, hour) => {
      responses += n;
      perHour[hour] = (perHour[hour] ?? 0) + n;
      if (hour < 6) night += n;
      if (weekday >= 5) weekend += n;
    });
  });
  return {
    ...rhythm,
    peakHour: perHour.indexOf(Math.max(...perHour)),
    nightShare: responses ? night / responses : 0,
    weekendShare: responses ? weekend / responses : 0,
  };
}

export function derive(report: UsageReport): Insights {
  const toolTotals = new Map<ToolId, { cost: number; tokens: number }>();
  const modelTotals = new Map<string, { cost: number; tokens: number }>();
  const dayCost = new Map<string, Map<ToolId, { cost: number; tokens: number }>>();
  let totalTokens = 0;
  let totalCost = 0;
  let cacheRead = 0;

  for (const row of report.rows) {
    const tokens = row.input + row.output + row.cacheRead + row.cacheWrite;
    totalTokens += tokens;
    totalCost += row.cost;
    cacheRead += row.cacheRead;

    const tool = toolTotals.get(row.tool) ?? { cost: 0, tokens: 0 };
    tool.cost += row.cost;
    tool.tokens += tokens;
    toolTotals.set(row.tool, tool);

    const model = modelTotals.get(row.model) ?? { cost: 0, tokens: 0 };
    model.cost += row.cost;
    model.tokens += tokens;
    modelTotals.set(row.model, model);

    const day = dayCost.get(row.date) ?? new Map<ToolId, { cost: number; tokens: number }>();
    const cell = day.get(row.tool) ?? { cost: 0, tokens: 0 };
    cell.cost += row.cost;
    cell.tokens += tokens;
    day.set(row.tool, cell);
    dayCost.set(row.date, day);
  }

  const sessionsOf = new Map(report.sessions.map((s) => [s.tool, s.sessions]));
  const byCost = totalCost > 0;
  const tools: ToolShare[] = [...toolTotals]
    .map(([tool, v]) => ({
      tool,
      cost: v.cost,
      tokens: v.tokens,
      sessions: sessionsOf.get(tool) ?? 0,
      share: byCost ? v.cost / totalCost : totalTokens ? v.tokens / totalTokens : 0,
    }))
    .sort((a, b) => b.share - a.share || a.tool.localeCompare(b.tool));

  const dates = [...dayCost.keys()].sort();
  const daily: DayPoint[] = [];
  let streak: Insights['streak'] = null;
  let busiestDay: Insights['busiestDay'] = null;
  if (dates.length) {
    const last = dates[dates.length - 1]!;
    let runStart = '';
    let runDays = 0;
    for (let date = dates[0]!; date <= last; date = nextDate(date)) {
      const day = dayCost.get(date);
      const byTool = tools.map((t) => day?.get(t.tool)?.[byCost ? 'cost' : 'tokens'] ?? 0);
      const total = byTool.reduce((a, b) => a + b, 0);
      daily.push({ date, total, byTool });
      if (day) {
        if (runDays === 0) runStart = date;
        runDays += 1;
        if (!streak || runDays > streak.days) streak = { days: runDays, from: runStart, to: date };
        if (!busiestDay || total > busiestDay.cost) busiestDay = { date, cost: total };
      } else {
        runDays = 0;
      }
    }
  }

  return {
    year: Number(report.range.from.slice(0, 4)),
    totalTokens,
    totalCost,
    priced: byCost,
    sessions: report.sessions.reduce((a, s) => a + s.sessions, 0),
    tools,
    topModels: [...modelTotals]
      .map(([model, v]) => ({ model, ...v }))
      .sort((a, b) => b.cost - a.cost || b.tokens - a.tokens)
      .slice(0, 5),
    cacheReadShare: totalTokens ? cacheRead / totalTokens : 0,
    daily,
    activeDays: dates.length,
    activeMonths: new Set(dates.map((d) => d.slice(0, 7))).size,
    busiestDay,
    streak,
    rhythm: deriveRhythm(report.rhythm),
  };
}
