import type { Insights } from '@insights/derive';
import { int, pct, toolName, zhBig } from '@insights/format';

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
  /** Months a subscription was paid for. */
  months: number;
  /** The subscription that would roughly match this much use; the reader can change it. */
  defaultPlan: number;
  tools: ToolView[];
  daily: { dates: string[]; series: number[][] };
  streak: number;
  bars: number[];
  rhythm: {
    heat: number[][];
    peakHour: number;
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
  const months = Math.max(1, insights.activeMonths);
  const monthlyAtList = insights.totalCost / months;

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

  const r = insights.rhythm;
  return {
    year: insights.year,
    tokens: zhBig(insights.totalTokens),
    sessions: int(insights.sessions),
    activeDays: insights.activeDays,
    cost: insights.totalCost,
    unit: insights.priced ? 'usd' : 'tokens',
    months,
    defaultPlan: monthlyAtList > 2000 ? 200 : monthlyAtList > 300 ? 100 : 20,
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
    rhythm: r && {
      heat: r.heat,
      peakHour: r.peakHour,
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

/** `$91,035`; cents only below ten dollars, none on a round zero. */
export function usd(n: number): string {
  return n > 0 && n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n).toLocaleString('en-US')}`;
}
