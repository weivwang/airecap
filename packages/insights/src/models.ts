import type { UsageRow } from '../../scanner/src/schema.ts';
import { modelName } from './format.ts';

export interface ModelUse {
  /** Display name: the logged id without vendor prefix or date suffix. */
  model: string;
  tokens: number;
  cost: number;
  /** Calendar days it was used on. */
  days: number;
  /** What a million of its tokens came to at list price, cache reads included; null without a list price. */
  perMillion: number | null;
}

/** A run of consecutive months with the same most-used model. Months are 1..12. */
export interface Era {
  model: string;
  from: number;
  to: number;
}

export interface ModelInsights {
  /** Distinct models with any usage. */
  count: number;
  /** Every model with usage, most tokens first. */
  uses: ModelUse[];
  /** The model each day leaned on most, by date: by list price when the day has any, else by tokens. */
  dayTop: Record<string, string>;
  /** Most tokens. */
  favourite: ModelUse | null;
  /** Largest list-price total; null when nothing has a list price. */
  costliest: ModelUse | null;
  /** Lowest and highest price per million tokens among models used enough to compare; null unless there are two. */
  cheapest: ModelUse | null;
  dearest: ModelUse | null;
  /** The most-used model month by month, consecutive months merged. */
  eras: Era[];
}

/**
 * A model needs this share of all tokens before its price per token is compared: one afternoon
 * with an odd model would otherwise be the year's cheapest or dearest.
 */
const MIN_COMPARED_SHARE = 0.01;

/** Ids tools log when they do not know the model; they are not something a person chose. */
const PLACEHOLDERS = new Set(['<synthetic>', 'default-model', 'unknown', 'auto', '']);

export function deriveModels(rows: UsageRow[]): ModelInsights {
  const totals = new Map<string, { tokens: number; cost: number; days: Set<string> }>();
  const months = new Map<number, Map<string, number>>();
  const days = new Map<string, Map<string, { tokens: number; cost: number }>>();
  let allTokens = 0;
  for (const row of rows) {
    if (PLACEHOLDERS.has(row.model.toLowerCase())) continue;
    const tokens = row.input + row.output + row.cacheRead + row.cacheWrite;
    if (tokens <= 0) continue;
    const model = modelName(row.model);
    allTokens += tokens;
    const total = totals.get(model) ?? { tokens: 0, cost: 0, days: new Set<string>() };
    total.tokens += tokens;
    total.cost += row.cost;
    total.days.add(row.date);
    totals.set(model, total);
    const month = Number(row.date.slice(5, 7));
    const inMonth = months.get(month) ?? new Map<string, number>();
    inMonth.set(model, (inMonth.get(model) ?? 0) + tokens);
    months.set(month, inMonth);
    const inDay = days.get(row.date) ?? new Map<string, { tokens: number; cost: number }>();
    const cell = inDay.get(model) ?? { tokens: 0, cost: 0 };
    cell.tokens += tokens;
    cell.cost += row.cost;
    inDay.set(model, cell);
    days.set(row.date, inDay);
  }

  const dayTop: Record<string, string> = {};
  for (const [date, inDay] of days) {
    const by = [...inDay.values()].some((c) => c.cost > 0) ? 'cost' : 'tokens';
    dayTop[date] = [...inDay].sort((a, b) => b[1][by] - a[1][by] || a[0].localeCompare(b[0]))[0]![0];
  }

  const uses: ModelUse[] = [...totals]
    .map(([model, t]) => ({
      model,
      tokens: t.tokens,
      cost: t.cost,
      days: t.days.size,
      perMillion: t.cost > 0 ? t.cost / (t.tokens / 1e6) : null,
    }))
    .sort((a, b) => b.tokens - a.tokens || a.model.localeCompare(b.model));

  const priced = uses.filter((u) => u.perMillion !== null);
  const compared = priced
    .filter((u) => u.tokens / allTokens >= MIN_COMPARED_SHARE)
    .sort((a, b) => a.perMillion! - b.perMillion!);

  const eras: Era[] = [];
  for (const month of [...months.keys()].sort((a, b) => a - b)) {
    const top = [...months.get(month)!].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0];
    const last = eras[eras.length - 1];
    if (last && last.model === top && last.to === month - 1) last.to = month;
    else eras.push({ model: top, from: month, to: month });
  }

  return {
    count: uses.length,
    uses,
    dayTop,
    favourite: uses[0] ?? null,
    costliest: priced.length ? priced.reduce((a, b) => (b.cost > a.cost ? b : a)) : null,
    cheapest: compared.length >= 2 ? compared[0]! : null,
    dearest: compared.length >= 2 ? compared[compared.length - 1]! : null,
    eras,
  };
}
