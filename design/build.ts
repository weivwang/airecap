// Renders the design mock from a real scan: node --import tsx design/build.ts <report.json> [out.html]
// The page is one self-contained file so it can be opened or screenshotted without a server.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import QRCode from 'qrcode';
import type { UsageReport } from '../packages/scanner/src/schema.js';
import { derive } from '../packages/insights/src/derive.js';
import { int, pct, toolName, zhBig } from '../packages/insights/src/format.js';

const here = dirname(fileURLToPath(import.meta.url));
const [reportPath, outPath = resolve(here, 'out/report.html')] = process.argv.slice(2);
if (!reportPath) throw new Error('usage: build.ts <report.json> [out.html]');

/** Where the QR code leads. The domain is not chosen yet. */
const SITE_URL = 'https://example.com';

/** What people commonly pay per month, in USD; 0 is "my company pays". Anything else is typed in. */
const PLANS = [0, 20, 100, 200];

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
};
const OTHER_COLOR = '#6b6b70';
/** Lines a chart can carry before they stop being told apart. */
const MAX_SERIES = 4;
/** A tool below this share of the total is too thin to draw; it joins "其他". */
const MIN_SHARE = 0.01;
/** Bars in the receipt's strip; more than this and they blur at card size. */
const MAX_BARS = 72;

const report = JSON.parse(await readFile(reportPath, 'utf8')) as UsageReport;
const insights = derive(report);

// The subscription that would roughly match this much use; the reader can change it.
const monthlyAtList = insights.totalCost / Math.max(1, insights.activeMonths);
const plan = monthlyAtList > 2000 ? 200 : monthlyAtList > 300 ? 100 : 20;

const indexed = insights.tools.map((t, index) => ({ ...t, index }));
const named = indexed.filter((t) => TOOL_COLORS[t.tool] && t.share >= MIN_SHARE).slice(0, MAX_SERIES);
const rest = indexed.filter((t) => !named.includes(t));
const groups = [
  ...named.map((t) => ({ name: toolName(t.tool), color: TOOL_COLORS[t.tool]!, members: [t] })),
  ...(rest.length ? [{ name: '其他', color: OTHER_COLOR, members: rest }] : []),
];
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);

const tools = groups.map((g) => {
  const share = sum(g.members.map((m) => m.share));
  return { name: g.name, color: g.color, cost: sum(g.members.map((m) => m.cost)), ratio: share, share: pct(share) };
});

const barSize = Math.ceil(insights.daily.length / MAX_BARS);
const bars: number[] = [];
for (let i = 0; i < insights.daily.length; i += barSize) {
  bars.push(sum(insights.daily.slice(i, i + barSize).map((d) => d.total)));
}

const qr = await QRCode.toString(SITE_URL, {
  type: 'svg',
  margin: 0,
  errorCorrectionLevel: 'M',
  color: { dark: '#1c1b19', light: '#0000' },
});

const r = insights.rhythm;
const vm = {
  year: insights.year,
  tokens: zhBig(insights.totalTokens),
  sessions: int(insights.sessions),
  activeDays: insights.activeDays,
  cost: insights.totalCost,
  months: Math.max(1, insights.activeMonths),
  plan,
  plans: PLANS,
  insights,
  tools,
  daily: {
    dates: insights.daily.map((d) => d.date),
    series: groups.map((g) => insights.daily.map((d) => sum(g.members.map((m) => d.byTool[m.index] ?? 0)))),
  },
  streak: insights.streak?.days ?? 0,
  bars,
  qr,
  rhythm: r && {
    heat: r.heat,
    peakHour: r.peakHour,
    lateNights: r.lateNights,
    parallel: r.peakParallel?.sessions ?? 0,
    subagents: int(r.subagentRuns),
    activeHours: int(r.activeMinutes / 60),
    longest: r.longestSession ? int(r.longestSession.minutes / 60) : '',
  },
};

// The page picks the persona with the same code the site will run, not a copy of its rules.
const bundle = await build({
  entryPoints: [resolve(here, '../packages/insights/src/persona.ts')],
  bundle: true,
  format: 'iife',
  globalName: 'Insights',
  minify: true,
  write: false,
});

const template = await readFile(resolve(here, 'report.html'), 'utf8');
await mkdir(dirname(outPath), { recursive: true });
// "<" is escaped so no value can close the script element the data sits in.
await writeFile(
  outPath,
  template
    .replace('__VM__', () => JSON.stringify(vm).replace(/</g, '\\u003c'))
    .replace('__INSIGHTS_JS__', () => bundle.outputFiles[0]!.text),
);
console.log(outPath);
