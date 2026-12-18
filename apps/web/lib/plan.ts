/**
 * The monthly subscription a reader says they pay, in USD. It turns list-price value into
 * "how many times over", and travels in the link as `?p=` so a shared receipt shows the same.
 */

/** What people commonly pay per month; 0 is "my company pays". Anything else is typed in. */
export const PLANS = [0, 20, 100, 200];

/** The largest amount a link may carry; above it the number is noise, not a plan. */
const MAX_PLAN = 100_000;

/** The `p` query value as a plan, or null when the link carries none. */
export function planFrom(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^\d{1,6}$/.test(value)) return null;
  const plan = Number(value);
  return plan <= MAX_PLAN ? plan : null;
}
