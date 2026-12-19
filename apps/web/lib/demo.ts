import type { UsageReport, UsageRow } from '@scanner/schema';

/**
 * A made-up year, for the home page and /demo. Every surface that shows it says "示例".
 * Deterministic, so the sample card looks the same on every visit.
 */

/** Small seeded generator (mulberry32): the sample must not change between renders. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const YEAR = 2026;
const FIRST = Date.UTC(YEAR, 2, 2);
const LAST = Date.UTC(YEAR, 11, 18);
const DAY_MS = 86_400_000;

interface Model {
  model: string;
  /** List price per million cache-read-heavy tokens (USD). */
  perMillion: number;
}

/** Tool, share of a day's spend, the model in use, and the one it replaced in a given month (1..12). */
const MIX: { tool: string; share: number; now: Model; replaced?: Model & { in: number } }[] = [
  {
    tool: 'claude',
    share: 0.62,
    now: { model: 'claude-opus-5-5', perMillion: 0.55 },
    replaced: { model: 'claude-opus-5', perMillion: 0.7, in: 9 },
  },
  {
    tool: 'codex',
    share: 0.31,
    now: { model: 'gpt-6.3-astra', perMillion: 0.9 },
    replaced: { model: 'gpt-6-sol', perMillion: 1.4, in: 11 },
  },
  { tool: 'kimi', share: 0.07, now: { model: 'k3.1-pro', perMillion: 0.2 } },
];

/** The subscriptions the sample report's owner ticked. */
export const DEMO_SUBSCRIPTIONS = ['claude', 'chatgpt', 'cursor', 'kimi', 'doubao'];

export function demoReport(): UsageReport {
  const random = seeded(2026);
  const rows: UsageRow[] = [];
  for (let t = FIRST, i = 0; t <= LAST; t += DAY_MS, i++) {
    const weekday = new Date(t).getUTCDay();
    // A few days off, lighter weekends, and a slow climb through the year.
    if (random() < (weekday === 0 || weekday === 6 ? 0.45 : 0.06)) continue;
    const dayCost = (12 + i * 0.22) * (0.35 + random() * 1.5) * (random() < 0.06 ? 3.2 : 1);
    for (const m of MIX) {
      if (random() < 0.25 && m.share < 0.5) continue;
      const cost = dayCost * m.share * (0.7 + random() * 0.6);
      const used = m.replaced && new Date(t).getUTCMonth() + 1 < m.replaced.in ? m.replaced : m.now;
      const tokens = Math.round((cost / used.perMillion) * 1e6);
      rows.push({
        date: new Date(t).toISOString().slice(0, 10),
        tool: m.tool,
        model: used.model,
        input: Math.round(tokens * 0.012),
        output: Math.round(tokens * 0.006),
        cacheRead: Math.round(tokens * 0.962),
        cacheWrite: Math.round(tokens * 0.02),
        cost: Math.round(cost * 100) / 100,
      });
    }
  }

  // Office hours, a second wind after dinner, a thin tail past midnight.
  const hourWeight = [3, 2, 1, 0, 0, 0, 0, 1, 4, 9, 16, 18, 9, 11, 17, 19, 18, 13, 7, 9, 14, 15, 11, 6];
  const heat = Array.from({ length: 7 }, (_, weekday) =>
    hourWeight.map((w) => Math.round(w * (weekday >= 5 ? 22 : 60) * (0.7 + random() * 0.6))),
  );

  return {
    schema: 1,
    generatedAt: new Date(LAST).toISOString(),
    timezone: 'Asia/Shanghai',
    range: { from: `${YEAR}-01-01`, to: new Date(LAST).toISOString().slice(0, 10) },
    rows,
    sessions: [
      { tool: 'claude', sessions: 1210 },
      { tool: 'codex', sessions: 420 },
      { tool: 'kimi', sessions: 88 },
    ],
    unpricedModels: [],
    rhythm: {
      heat,
      activeMinutes: 38_400,
      longestSession: { minutes: 430, date: `${YEAR}-09-12` },
      peakParallel: { sessions: 6, date: `${YEAR}-11-03` },
      subagentRuns: 412,
      lateNights: 37,
    },
    skipped: 0,
  };
}
