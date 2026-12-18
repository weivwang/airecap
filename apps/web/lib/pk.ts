import type { Insights } from '@insights/derive';
import { int, usd, zhBig } from '@insights/format';

export interface PkRow {
  label: string;
  a: string;
  b: string;
  /** Who has more; null on a tie. */
  win: 'a' | 'b' | null;
}

interface Measure {
  label: string;
  /** Null when the report cannot say (no list price, no timing). */
  value(i: Insights): number | null;
  format(n: number): string;
}

const tokens = (n: number) => {
  const big = zhBig(n);
  return big.unit ? `${big.value} ${big.unit}` : big.value;
};

/** What two years are compared on, in receipt order. More is better on every line. */
const MEASURES: Measure[] = [
  { label: 'API 标价', value: (i) => (i.priced ? i.totalCost : null), format: usd },
  { label: 'Token', value: (i) => i.totalTokens, format: tokens },
  { label: '活跃天数', value: (i) => i.activeDays, format: (n) => `${int(n)} 天` },
  { label: '最长连续', value: (i) => i.streak?.days ?? 0, format: (n) => `${int(n)} 天` },
  { label: '凌晨开工', value: (i) => i.rhythm?.lateNights ?? null, format: (n) => `${int(n)} 夜` },
  { label: 'Agent 峰值', value: (i) => i.rhythm?.peakParallel?.sessions ?? null, format: (n) => `${int(n)} 个` },
];

/** The lines both reports can answer, and how many each side wins. */
export function compare(a: Insights, b: Insights): { rows: PkRow[]; score: [number, number] } {
  const rows: PkRow[] = [];
  const score: [number, number] = [0, 0];
  for (const m of MEASURES) {
    const [va, vb] = [m.value(a), m.value(b)];
    if (va === null || vb === null) continue;
    const win = va > vb ? 'a' : vb > va ? 'b' : null;
    if (win) score[win === 'a' ? 0 : 1] += 1;
    rows.push({ label: m.label, a: m.format(va), b: m.format(vb), win });
  }
  return { rows, score };
}
