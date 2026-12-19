import type { Insights } from '@insights/derive';
import { int, pct, toolName } from '@insights/format';
import type { ModelUse } from '@insights/models';
import { buildCity, type CityView } from './city';
import { modelColors, OTHER_COLOR, TOOL_COLORS } from './colors';
import { zh, type Messages } from './messages/zh';

/** Lines a chart can carry before they stop being told apart. */
const MAX_SERIES = 4;
/** A tool below this share of the total is too thin to draw; it joins "其他". */
const MIN_SHARE = 0.01;
/** English words per token, the usual rule of thumb for turning tokens into prose. */
const WORDS_PER_TOKEN = 0.75;
/** A person reading without a break. */
const WORDS_READ_PER_MINUTE = 250;
/** A token set in type: four letters (the usual rule of thumb), two millimetres each. */
const MM_PER_TOKEN = 8;
/**
 * Rough electricity of inference, in watt-hours per 1,000 tokens. Written and freshly read tokens
 * follow Epoch AI's estimate for GPT-4o (0.3 Wh for a 500-token answer; 2.5 Wh once 10,000 tokens
 * are read first). A token read from cache is charged a tenth of a fresh one, as providers price it.
 */
const WH_PER_1K = { written: 0.6, read: 0.2, cached: 0.02 };
/** An electric car uses about 15 kWh per 100 km. */
const EV_KM_PER_KWH = 100 / 15;
/** Words in the seven Harry Potter novels, and in the first one. */
const HARRY_POTTER_WORDS = 1_084_170;
const FIRST_HARRY_POTTER_WORDS = 76_944;

/** One model worth pointing at: what it won, its name, and the number that made it win. */
export interface ModelTile {
  label: string;
  model: string;
  note: string;
}

export interface ToolView {
  name: string;
  color: string;
  /** In the report's unit: dollars, or tokens when nothing could be priced. */
  amount: number;
  /** Share of the total, 0..1. */
  ratio: number;
  share: string;
  /** The tools folded into "其他", each by name, so no tool a person used goes unlisted. */
  members?: { name: string; amount: string }[];
}

/** What the report page draws. Plain data, so a server component can hand it to the browser. */
export interface ReportView {
  year: number;
  tokens: { value: string; unit: string };
  /** The same in one piece, without and with the word: `1,137 亿`, `1,137 亿 token`. */
  tokensCount: string;
  tokensText: string;
  sessions: string;
  activeDays: number;
  /** List-price value in USD; 0 when none of the tools has a list price. */
  cost: number;
  /** What tool amounts, daily points and bars are measured in. */
  unit: Unit;
  tools: ToolView[];
  daily: { dates: string[]; series: number[][] };
  streak: number;
  /** The share card's skyline. */
  city: CityView;
  /** The most-used model's name; empty when no model is known. */
  favourite: string;
  models: {
    tiles: ModelTile[];
    count: number;
    /** The most-used model as it changed over the year; empty when it never changed. */
    eras: { months: string; model: string }[];
  };
  busiestDay: { date: string; amount: string } | null;
  busiestMonth: { month: string; amount: string } | null;
  /** The average conversation, in the report's unit; empty without conversations. */
  perSession: string;
  /** Longest run of days without any use. */
  longestBreak: number;
  /** What the models wrote. */
  output: { value: string; unit: string };
  outputCount: string;
  /**
   * The same in a book everyone knows: how many times over, and whether that is all seven
   * Harry Potter novels (`whole`) or only the first. Null below one book.
   */
  written: { count: string; whole: boolean } | null;
  /**
   * January to December: the month's most-used model in its card colour, and how the month
   * compares with the busiest one (0..1). Null for a month without a known model.
   */
  months: ({ model: string; color: string; share: number } | null)[];
  /**
   * The models used most, most tokens first, in their card colours: tokens as text (475 亿),
   * and the size against the first one (0..1).
   */
  ranking: { model: string; color: string; tokens: string; ratio: number }[];
  /** Tokens read per token written; empty when nothing was written. */
  readPerWrite: string;
  /** How long a person would take to read what the models wrote. */
  readTime: string;
  /** Every token of the year set in one line of type, in kilometres. */
  lineKm: number;
  /** A rough estimate of the electricity the year's tokens took, and how far an electric car goes on it. */
  power: { kwh: number; evKm: number };
  /** Every agent that ran: each conversation, and each sub-agent one of them spawned. */
  agents: string;
  /** Share of what was read that came from cache; empty when none did. */
  cacheHit: string;
  rhythm: {
    heat: number[][];
    peakHour: number;
    peakWeekday: string;
    lateNights: number;
    parallel: number;
    subagents: string;
    activeHours: string;
    longest: string;
  } | null;
}

export type Unit = 'usd' | 'tokens';

const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

/** Models on the ranking card. */
const MAX_RANKED = 5;

/** The report in the words, units and dates of `t`'s language. */
export function buildView(insights: Insights, t: Messages = zh): ReportView {
  const indexed = insights.tools.map((t, index) => ({ ...t, index }));
  const named = indexed.filter((t) => TOOL_COLORS[t.tool] && t.share >= MIN_SHARE).slice(0, MAX_SERIES);
  const rest = indexed.filter((t) => !named.includes(t));
  const groups = [
    ...named.map((t) => ({ name: toolName(t.tool), color: TOOL_COLORS[t.tool]!, members: [t] })),
    ...(rest.length ? [{ name: t.other, color: OTHER_COLOR, members: rest }] : []),
  ];

  const unit: Unit = insights.priced ? 'usd' : 'tokens';
  const m = insights.models;
  const tile = (label: string, use: ModelUse | null, note: (use: ModelUse) => string): ModelTile[] =>
    use ? [{ label, model: use.model, note: note(use) }] : [];
  const perMillion = (use: ModelUse) => t.report.perMillion(price(use.perMillion ?? 0));
  const amountOf = (n: number) => amount(n, unit, t);
  const words = insights.outputTokens * WORDS_PER_TOKEN;
  const written =
    words >= HARRY_POTTER_WORDS
      ? { count: int(words / HARRY_POTTER_WORDS), whole: true }
      : words >= FIRST_HARRY_POTTER_WORDS
        ? { count: int(words / FIRST_HARRY_POTTER_WORDS), whole: false }
        : null;
  const city = buildCity(insights, t.card.city.others);
  // One colour per model on every card: the skyline's models keep theirs, the rest take the next free ones.
  const ranked = m.uses.slice(0, MAX_RANKED);
  const skyline = city.legend.map((entry) => entry.name).filter((name) => m.uses.some((u) => u.model === name));
  const painted = [...new Set([...skyline, ...ranked.map((u) => u.model)])];
  const cityColor = new Map(modelColors(painted).map((color, i) => [painted[i]!, color]));
  const monthTotals = Array.from({ length: 12 }, () => 0);
  for (const d of insights.daily) monthTotals[Number(d.date.slice(5, 7)) - 1]! += d.total;
  const busiestMonthTotal = Math.max(...monthTotals);

  const r = insights.rhythm;
  const read = insights.totalTokens - insights.outputTokens;
  const kwh =
    (insights.outputTokens * WH_PER_1K.written + read * (1 - insights.cacheHit) * WH_PER_1K.read + read * insights.cacheHit * WH_PER_1K.cached) / 1e6;
  return {
    year: insights.year,
    tokens: t.big(insights.totalTokens),
    tokensCount: t.count(insights.totalTokens),
    tokensText: t.tokens(insights.totalTokens),
    sessions: int(insights.sessions),
    activeDays: insights.activeDays,
    cost: insights.totalCost,
    unit,
    tools: groups.map((g) => {
      const ratio = sum(g.members.map((m) => m.share));
      const amount = sum(g.members.map((m) => (insights.priced ? m.cost : m.tokens)));
      const members = g.members === rest
        ? rest.map((m) => ({
            name: toolName(m.tool),
            // A tool with no list price still shows what it used, in tokens.
            amount: insights.priced && m.cost > 0 ? amountOf(m.cost) : t.tokens(m.tokens),
          }))
        : undefined;
      return { name: g.name, color: g.color, amount, ratio, share: pct(ratio), members };
    }),
    daily: {
      dates: insights.daily.map((d) => d.date),
      series: groups.map((g) => insights.daily.map((d) => sum(g.members.map((m) => d.byTool[m.index] ?? 0)))),
    },
    streak: insights.streak?.days ?? 0,
    city,
    favourite: m.favourite?.model ?? '',
    models: {
      tiles: [
        ...tile(t.report.favourite, m.favourite, (u) => t.report.favouriteNote(t.tokens(u.tokens), u.days)),
        // The same model twice says nothing new.
        ...tile(t.report.costliest, m.costliest?.model === m.favourite?.model ? null : m.costliest, (u) => usd(u.cost)),
        ...tile(t.report.cheapest, m.cheapest, perMillion),
        ...tile(t.report.dearest, m.dearest, perMillion),
      ],
      count: m.count,
      eras:
        m.eras.length > 1
          ? m.eras.map((e) => ({ months: t.monthRange(e.from, e.to), model: e.model }))
          : [],
    },
    busiestDay: insights.busiestDay && { date: t.date(insights.busiestDay.date), amount: amountOf(insights.busiestDay.cost) },
    busiestMonth: insights.busiestMonth && { month: t.month(insights.busiestMonth.month), amount: amountOf(insights.busiestMonth.total) },
    perSession: insights.sessions
      ? amountOf((insights.priced ? insights.totalCost : insights.totalTokens) / insights.sessions)
      : '',
    longestBreak: insights.longestBreak,
    output: t.big(insights.outputTokens),
    outputCount: t.count(insights.outputTokens),
    written,
    months: monthTotals.map((total, i) => {
      const era = m.eras.find((e) => e.from <= i + 1 && i + 1 <= e.to);
      // An era runs across a month off; nobody lived anywhere that month.
      return era && total > 0
        ? { model: era.model, color: cityColor.get(era.model) ?? OTHER_COLOR, share: busiestMonthTotal ? total / busiestMonthTotal : 0 }
        : null;
    }),
    ranking: ranked.map((u) => ({
      model: u.model,
      color: cityColor.get(u.model) ?? OTHER_COLOR,
      tokens: t.count(u.tokens),
      ratio: u.tokens / ranked[0]!.tokens,
    })),
    readPerWrite: insights.readPerWrite && insights.readPerWrite >= 1 ? int(insights.readPerWrite) : '',
    readTime: words >= WORDS_READ_PER_MINUTE * 60 ? t.card.books.time(words / WORDS_READ_PER_MINUTE) : '',
    lineKm: (insights.totalTokens * MM_PER_TOKEN) / 1e6,
    power: { kwh, evKm: kwh * EV_KM_PER_KWH },
    // A sub-agent that Codex keeps as a conversation of its own is in both numbers; there are few.
    agents: int(insights.sessions + (r?.subagentRuns ?? 0)),
    cacheHit: insights.cacheHit > 0 ? pct(insights.cacheHit) : '',
    rhythm: r && {
      heat: r.heat,
      peakHour: r.peakHour,
      peakWeekday: t.weekdays[r.peakWeekday] ?? '',
      lateNights: r.lateNights,
      parallel: r.peakParallel?.sessions ?? 0,
      subagents: r.subagentRuns ? int(r.subagentRuns) : '',
      activeHours: int(r.activeMinutes / 60),
      longest: r.longestSession ? int(r.longestSession.minutes / 60) : '',
    },
  };
}

/** An amount in the report's unit: `$91,035`, or `1,137 亿` (`113.7B`) for tokens. */
export function amount(n: number, unit: Unit, t: Messages = zh): string {
  return unit === 'usd' ? usd(n) : t.count(n);
}

/** A price per million tokens: `$0.24`, `$13.73`; anything under a cent is `<$0.01`. */
export function price(n: number): string {
  return n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`;
}

/** `$91,035`; cents only below ten dollars, none on a round zero. */
export function usd(n: number): string {
  return n > 0 && n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString('en-US')}`;
}
