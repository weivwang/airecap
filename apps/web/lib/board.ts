import type { UsageReport } from '@scanner/schema';
import { derive, type Insights } from '@insights/derive';
import { toolName } from '@insights/format';
import { persona } from '@insights/persona';
import type { Listing, Metrics } from './store';

/** Longest name a board row can carry, in characters as a person counts them. */
export const MAX_NAME = 16;

/** Zero-width joiner: the one invisible character kept, because emoji such as 👩‍💻 are built with it. */
const ZWJ = '\u200d';

/**
 * The name someone typed, made safe to show: one line, nothing that hides or reorders text,
 * outer spaces trimmed. Null when nothing visible is left or it is too long.
 */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value
    .normalize('NFC')
    // Line breaks, tabs and every kind of space become one plain space.
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\p{Zs}]+/gu, ' ')
    // Zero-width and direction-override characters go, except the emoji joiner.
    .replace(/\p{Cf}/gu, (c) => (c === ZWJ ? c : ''))
    .trim();
  const length = [...name].length;
  const visible = /[^\p{Cf}\p{M}\s]/u.test(name);
  return visible && length <= MAX_NAME ? name : null;
}

export function metricsOf(insights: Insights): Metrics {
  return {
    cost: insights.totalCost,
    tokens: insights.totalTokens,
    streak: insights.streak?.days ?? 0,
    parallel: insights.rhythm?.peakParallel?.sessions ?? 0,
  };
}

/** What a board row shows beside the name, worked out exactly as the receipt does. */
export function listingOf(report: UsageReport, name: string, plan: number): Listing {
  const insights = derive(report);
  const months = Math.max(1, insights.activeMonths);
  const top = insights.tools[0];
  return {
    name,
    plan,
    persona: persona(insights, plan * months || null).title,
    tool: top ? toolName(top.tool) : '',
  };
}
