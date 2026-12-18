import type { Insights } from '@insights/derive';
import { int, pct, toolName, zhBig, zhDate } from '@insights/format';
import type { ModelUse } from '@insights/models';

/** A colour belongs to a tool, never to its rank. Tools without one fold into "其他". */
const TOOL_COLORS: Record<string, string> = {
  codex: '#338ced',
  claude: '#e76624',
  antigravity: '#00a888',
  kimi: '#d28e05',
  opencode: '#e24d8b',
  gemini: '#0aac23',
  copilot: '#9887ef',
  qwen: '#eb6263',
  codebuddy: '#149fb5',
  workbuddy: '#a3a51a',
};
const OTHER_COLOR = '#6b6b70';
/** Lines a chart can carry before they stop being told apart. */
const MAX_SERIES = 4;
/** A tool below this share of the total is too thin to draw; it joins "其他". */
const MIN_SHARE = 0.01;
/** Bars in the receipt's strip; more than this and they blur at card size. */
const MAX_BARS = 72;
/** English words per token, the usual rule of thumb for turning tokens into prose. */
const WORDS_PER_TOKEN = 0.75;
/** Words in the seven Harry Potter novels, and in the first one. */
const HARRY_POTTER_WORDS = 1_084_170;
const FIRST_HARRY_POTTER_WORDS = 76_944;
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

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
}

/** What the report page draws. Plain data, so a server component can hand it to the browser. */
export interface ReportView {
  year: number;
  tokens: { value: string; unit: string };
  sessions: string;
  activeDays: number;
  /** List-price value in USD; 0 when none of the tools has a list price. */
  cost: number;
  /** What tool amounts, daily points and bars are measured in. */
  unit: Unit;
  tools: ToolView[];
  daily: { dates: string[]; series: number[][] };
  streak: number;
  bars: number[];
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
  /** The same as shelves of a book everyone knows; null below one book. */
  books: string | null;
  /** Tokens read per token written; empty when nothing was written. */
  readPerWrite: string;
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

export function buildView(insights: Insights): ReportView {
  const indexed = insights.tools.map((t, index) => ({ ...t, index }));
  const named = indexed.filter((t) => TOOL_COLORS[t.tool] && t.share >= MIN_SHARE).slice(0, MAX_SERIES);
  const rest = indexed.filter((t) => !named.includes(t));
  const groups = [
    ...named.map((t) => ({ name: toolName(t.tool), color: TOOL_COLORS[t.tool]!, members: [t] })),
    ...(rest.length ? [{ name: '其他', color: OTHER_COLOR, members: rest }] : []),
  ];

  const barSize = Math.max(1, Math.ceil(insights.daily.length / MAX_BARS));
  const bars: number[] = [];
  for (let i = 0; i < insights.daily.length; i += barSize) {
    bars.push(sum(insights.daily.slice(i, i + barSize).map((d) => d.total)));
  }

  const unit: Unit = insights.priced ? 'usd' : 'tokens';
  const m = insights.models;
  const tile = (label: string, use: ModelUse | null, note: (use: ModelUse) => string): ModelTile[] =>
    use ? [{ label, model: use.model, note: note(use) }] : [];
  const perMillion = (use: ModelUse) => `均价 ${price(use.perMillion ?? 0)} / 百万 token`;
  const words = insights.outputTokens * WORDS_PER_TOKEN;

  const r = insights.rhythm;
  return {
    year: insights.year,
    tokens: zhBig(insights.totalTokens),
    sessions: int(insights.sessions),
    activeDays: insights.activeDays,
    cost: insights.totalCost,
    unit,
    tools: groups.map((g) => {
      const ratio = sum(g.members.map((m) => m.share));
      const amount = sum(g.members.map((m) => (insights.priced ? m.cost : m.tokens)));
      return { name: g.name, color: g.color, amount, ratio, share: pct(ratio) };
    }),
    daily: {
      dates: insights.daily.map((d) => d.date),
      series: groups.map((g) => insights.daily.map((d) => sum(g.members.map((m) => d.byTool[m.index] ?? 0)))),
    },
    streak: insights.streak?.days ?? 0,
    bars,
    favourite: m.favourite?.model ?? '',
    models: {
      tiles: [
        ...tile('最爱', m.favourite, (u) => `${amount(u.tokens, 'tokens')} token · 用了 ${u.days} 天`),
        // The same model twice says nothing new.
        ...tile('花钱最多', m.costliest?.model === m.favourite?.model ? null : m.costliest, (u) => usd(u.cost)),
        ...tile('最便宜', m.cheapest, perMillion),
        ...tile('最贵', m.dearest, perMillion),
      ],
      count: m.count,
      eras:
        m.eras.length > 1
          ? m.eras.map((e) => ({ months: e.from === e.to ? `${e.from} 月` : `${e.from}–${e.to} 月`, model: e.model }))
          : [],
    },
    busiestDay: insights.busiestDay && { date: zhDate(insights.busiestDay.date), amount: amount(insights.busiestDay.cost, unit) },
    busiestMonth: insights.busiestMonth && { month: `${insights.busiestMonth.month} 月`, amount: amount(insights.busiestMonth.total, unit) },
    perSession: insights.sessions
      ? amount((insights.priced ? insights.totalCost : insights.totalTokens) / insights.sessions, unit)
      : '',
    longestBreak: insights.longestBreak,
    output: zhBig(insights.outputTokens),
    books:
      words >= HARRY_POTTER_WORDS
        ? `约 ${int(words / HARRY_POTTER_WORDS)} 套《哈利·波特》`
        : words >= FIRST_HARRY_POTTER_WORDS
          ? `约 ${int(words / FIRST_HARRY_POTTER_WORDS)} 本《哈利·波特与魔法石》`
          : null,
    readPerWrite: insights.readPerWrite && insights.readPerWrite >= 1 ? int(insights.readPerWrite) : '',
    cacheHit: insights.cacheHit > 0 ? pct(insights.cacheHit) : '',
    rhythm: r && {
      heat: r.heat,
      peakHour: r.peakHour,
      peakWeekday: WEEKDAYS[r.peakWeekday] ?? '',
      lateNights: r.lateNights,
      parallel: r.peakParallel?.sessions ?? 0,
      subagents: r.subagentRuns ? int(r.subagentRuns) : '',
      activeHours: int(r.activeMinutes / 60),
      longest: r.longestSession ? int(r.longestSession.minutes / 60) : '',
    },
  };
}

/** An amount in the report's unit: `$91,035`, or `1,137 亿` for tokens. */
export function amount(n: number, unit: Unit): string {
  if (unit === 'usd') return usd(n);
  const big = zhBig(n);
  return big.unit ? `${big.value} ${big.unit}` : big.value;
}

/** A price per million tokens: `$0.24`, `$13.73`; anything under a cent is `<$0.01`. */
export function price(n: number): string {
  return n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`;
}

/** `$91,035`; cents only below ten dollars, none on a round zero. */
export function usd(n: number): string {
  return n > 0 && n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString('en-US')}`;
}
