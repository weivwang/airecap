import { cleanEvent, SOURCES, type Event } from './event-names';
import { db } from './store';

/**
 * The site's own counts: one row per day, name and detail, holding how many times it happened.
 * There is no row per visit and no column for an address, a browser or a report, so the table
 * cannot say who did anything.
 */

/** Days are China's calendar days, where most visitors are. */
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Distinct sites a day's visits may be told apart by; past it the rest count as 'other'. */
const MAX_SOURCES = 100;
/** Events one request from a page may carry: a page view, with a first visit and where it came from. */
export const MAX_EVENTS = 4;

export function dayOf(now: Date = new Date()): string {
  return DAY.format(now);
}

/**
 * Adds one to each event's count for today. Counting never fails the thing being counted: an
 * error is logged and the caller carries on.
 */
export async function count(events: Event[], now: Date = new Date()): Promise<void> {
  try {
    const client = await db();
    const day = dayOf(now);
    for (let [name, dim] of events) {
      if (name === 'source' && !(SOURCES as readonly string[]).includes(dim)) {
        const known = await client.execute({ sql: "SELECT COUNT(*) AS n, SUM(dim = ?) AS seen FROM events WHERE day = ? AND name = 'source'", args: [dim, day] });
        if (!Number(known.rows[0]?.seen) && Number(known.rows[0]?.n) >= MAX_SOURCES) dim = 'other';
      }
      await client.execute({
        sql: 'INSERT INTO events (day, name, dim, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, name, dim) DO UPDATE SET n = n + 1',
        args: [day, name, dim],
      });
    }
  } catch (error) {
    console.error('could not count', events.map(([name]) => name).join(','), error instanceof Error ? error.message : error);
  }
}

/** What a page sent, kept only where every event is one a page may count. */
export function cleanEvents(body: unknown): Event[] | null {
  if (!Array.isArray(body) || body.length === 0 || body.length > MAX_EVENTS) return null;
  const events = body.map(cleanEvent);
  return events.every((e): e is Event => e !== null) ? events : null;
}

export interface Count {
  day: string;
  name: string;
  dim: string;
  n: number;
}

/** Every count of the last `days` days, today included. */
export async function counts(days: number, now: Date = new Date()): Promise<Count[]> {
  const from = dayOf(new Date(now.getTime() - (days - 1) * 86_400_000));
  const result = await (await db()).execute({ sql: 'SELECT day, name, dim, n FROM events WHERE day >= ? ORDER BY day', args: [from] });
  return result.rows.map((r) => ({ day: String(r.day), name: String(r.name), dim: String(r.dim), n: Number(r.n) }));
}

/** The last `days` days, newest first. */
export function lastDays(days: number, now: Date = new Date()): string[] {
  return Array.from({ length: days }, (_, i) => dayOf(new Date(now.getTime() - i * 86_400_000)));
}
