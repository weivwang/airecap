import type { Insights } from '@insights/derive';
import { int, usd } from '@insights/format';
import { zh, type Messages } from './messages/zh';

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

/** What two years are compared on, in report order. More is better on every line. */
const measures = (t: Messages): Measure[] => [
  { label: t.board.cost, value: (i) => (i.priced ? i.totalCost : null), format: usd },
  { label: t.board.tokens, value: (i) => i.totalTokens, format: t.count },
  { label: t.board.activeDays, value: (i) => i.activeDays, format: (n) => t.days(int(n)) },
  { label: t.board.streak, value: (i) => i.streak?.days ?? 0, format: (n) => t.days(int(n)) },
  { label: t.board.lateNights, value: (i) => i.rhythm?.lateNights ?? null, format: (n) => t.board.nights(int(n)) },
  { label: t.board.parallel, value: (i) => i.rhythm?.peakParallel?.sessions ?? null, format: (n) => t.items(int(n)) },
];

/** The lines both reports can answer, and how many each side wins. */
export function compare(a: Insights, b: Insights, t: Messages = zh): { rows: PkRow[]; score: [number, number] } {
  const rows: PkRow[] = [];
  const score: [number, number] = [0, 0];
  for (const m of measures(t)) {
    const [va, vb] = [m.value(a), m.value(b)];
    if (va === null || vb === null) continue;
    const win = va > vb ? 'a' : vb > va ? 'b' : null;
    if (win) score[win === 'a' ? 0 : 1] += 1;
    rows.push({ label: m.label, a: m.format(va), b: m.format(vb), win });
  }
  return { rows, score };
}
