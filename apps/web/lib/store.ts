import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createClient, type Client } from '@libsql/client';
import type { UsageReport } from '@scanner/schema';
import { parseReport } from '@scanner/validate';
import { cleanSubscriptions } from './subscriptions';

/**
 * Where reports are kept: one row per upload. A row holds the validated report (numbers, dates,
 * tool ids and model ids; see the schema), four numbers copied out of it for sorting, the hash of
 * the key that proves who uploaded it, and two things only that person can add: the name they
 * typed when putting it on the board, and which AI subscriptions they ticked from a fixed list.
 * There is no column that could hold anything about a conversation or a machine.
 */

/** A local SQLite file when no database is configured, so the site runs with no setup. */
const LOCAL_URL = 'file:.data/reports.db';

const ID_ALPHABET = '0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
/** 12 characters of a 59-letter alphabet: about 70 bits, so a link cannot be guessed. */
const ID_LENGTH = 12;
/** Bytes of randomness in an owner key. */
const KEY_BYTES = 24;

/** Added after the first version of the table; a database created before them gets them here. */
const ADDED_COLUMNS: Record<string, string> = {
  owner: 'TEXT',
  cost: 'REAL',
  tokens: 'REAL',
  streak: 'INTEGER',
  parallel: 'INTEGER',
  name: 'TEXT',
  persona: 'TEXT',
  tool: 'TEXT',
  subscriptions: 'TEXT',
};

let ready: Promise<Client> | undefined;

/** The one connection, with its tables in place. */
export function db(): Promise<Client> {
  ready ??= (async () => {
    const url = process.env.DATABASE_URL ?? LOCAL_URL;
    if (url === LOCAL_URL) mkdirSync('.data', { recursive: true });
    const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
    await client.execute(
      'CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, report TEXT NOT NULL)',
    );
    const existing = new Set((await client.execute('PRAGMA table_info(reports)')).rows.map((r) => String(r.name)));
    for (const [column, type] of Object.entries(ADDED_COLUMNS)) {
      if (!existing.has(column)) await client.execute(`ALTER TABLE reports ADD COLUMN ${column} ${type}`);
    }
    await client.execute('CREATE INDEX IF NOT EXISTS reports_board ON reports (name) WHERE name IS NOT NULL');
    // The site's own counts (lib/events.ts): how many times a named thing happened on a day.
    await client.execute(
      'CREATE TABLE IF NOT EXISTS events (day TEXT NOT NULL, name TEXT NOT NULL, dim TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, name, dim))',
    );
    return client;
  })();
  // A failed start is retried by the next request rather than cached forever.
  ready.catch(() => {
    ready = undefined;
  });
  return ready;
}

function newId(): string {
  let id = '';
  for (let i = 0; i < ID_LENGTH; i++) id += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  return id;
}

export function isReportId(id: string): boolean {
  return id.length === ID_LENGTH && [...id].every((c) => ID_ALPHABET.includes(c));
}

const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

/** The numbers a board sorts by. Copied from the report when it is saved; a report never changes. */
export interface Metrics {
  cost: number;
  tokens: number;
  streak: number;
  parallel: number;
}

/**
 * Stores a report that has already passed `parseReport`. The key is returned once, to the
 * uploader, and only its hash is kept: holding it is what lets someone list or delete the report.
 */
export async function saveReport(report: UsageReport, metrics: Metrics): Promise<{ id: string; key: string }> {
  const id = newId();
  const key = randomBytes(KEY_BYTES).toString('base64url');
  await (await db()).execute({
    sql: 'INSERT INTO reports (id, created_at, report, owner, cost, tokens, streak, parallel) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    args: [id, new Date().toISOString(), JSON.stringify(report), hashKey(key), metrics.cost, metrics.tokens, metrics.streak, metrics.parallel],
  });
  return { id, key };
}

export async function loadReport(id: string): Promise<UsageReport | null> {
  if (!isReportId(id)) return null;
  const result = await (await db()).execute({ sql: 'SELECT report FROM reports WHERE id = ?', args: [id] });
  const stored = result.rows[0]?.report;
  if (typeof stored !== 'string') return null;
  // Read back through the same allowlist, so a row can never hand the page anything else.
  const parsed = parseReport(JSON.parse(stored));
  return parsed.ok ? parsed.report : null;
}

/** True when `key` is the one handed out when report `id` was uploaded. */
async function owns(client: Client, id: string, key: unknown): Promise<boolean> {
  if (!isReportId(id) || typeof key !== 'string' || !key) return false;
  const stored = (await client.execute({ sql: 'SELECT owner FROM reports WHERE id = ?', args: [id] })).rows[0]?.owner;
  if (typeof stored !== 'string') return false;
  const given = Buffer.from(hashKey(key));
  const kept = Buffer.from(stored);
  return given.length === kept.length && timingSafeEqual(given, kept);
}

/** What the owner shows next to their numbers on the board. */
export interface Listing {
  name: string;
  /** Persona id (a title, in rows listed before ids were kept) and main tool, as their report shows them. */
  persona: string;
  tool: string;
}

/** Each returns false when the key does not own the report (or there is no such report). */
export async function listReport(id: string, key: unknown, listing: Listing): Promise<boolean> {
  const client = await db();
  if (!(await owns(client, id, key))) return false;
  await client.execute({
    sql: 'UPDATE reports SET name = ?, persona = ?, tool = ? WHERE id = ?',
    args: [listing.name, listing.persona, listing.tool, id],
  });
  return true;
}

export async function unlistReport(id: string, key: unknown): Promise<boolean> {
  const client = await db();
  if (!(await owns(client, id, key))) return false;
  await client.execute({ sql: 'UPDATE reports SET name = NULL, persona = NULL, tool = NULL WHERE id = ?', args: [id] });
  return true;
}

/** `chosen` has already passed `cleanSubscriptions`. False when the key does not own the report. */
export async function setSubscriptions(id: string, key: unknown, chosen: string[]): Promise<boolean> {
  const client = await db();
  if (!(await owns(client, id, key))) return false;
  await client.execute({ sql: 'UPDATE reports SET subscriptions = ? WHERE id = ?', args: [chosen.join(',') || null, id] });
  return true;
}

/** The subscriptions the uploader ticked; empty when none, or when there is no such report. */
export async function loadSubscriptions(id: string): Promise<string[]> {
  if (!isReportId(id)) return [];
  const stored = (await (await db()).execute({ sql: 'SELECT subscriptions FROM reports WHERE id = ?', args: [id] })).rows[0]?.subscriptions;
  // Read back through the same list, so a row can never hand the page anything else.
  return typeof stored === 'string' ? (cleanSubscriptions(stored.split(',')) ?? []) : [];
}

export async function deleteReport(id: string, key: unknown): Promise<boolean> {
  const client = await db();
  if (!(await owns(client, id, key))) return false;
  await client.execute({ sql: 'DELETE FROM reports WHERE id = ?', args: [id] });
  return true;
}

/** How many reports there are, and how many of them are on the board. */
export async function totals(): Promise<{ reports: number; listed: number }> {
  const row = (await (await db()).execute('SELECT COUNT(*) AS reports, COUNT(name) AS listed FROM reports')).rows[0];
  return { reports: Number(row?.reports ?? 0), listed: Number(row?.listed ?? 0) };
}

export type BoardMetric = keyof Metrics;
export const BOARD_METRICS: BoardMetric[] = ['cost', 'tokens', 'streak', 'parallel'];
/** Rows a board shows. */
export const BOARD_SIZE = 100;

export interface BoardRow extends Metrics, Listing {
  id: string;
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0));

/** The listed reports, largest `metric` first; ties go to whoever uploaded earlier. */
export async function board(metric: BoardMetric): Promise<BoardRow[]> {
  // `metric` is one of four literal column names, checked here because it is spliced into SQL.
  if (!BOARD_METRICS.includes(metric)) throw new Error('unknown board metric');
  const result = await (await db()).execute({
    sql: `SELECT id, name, persona, tool, cost, tokens, streak, parallel FROM reports
          WHERE name IS NOT NULL AND ${metric} > 0 ORDER BY ${metric} DESC, created_at ASC LIMIT ?`,
    args: [BOARD_SIZE],
  });
  return result.rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    persona: String(r.persona ?? ''),
    tool: String(r.tool ?? ''),
    cost: num(r.cost),
    tokens: num(r.tokens),
    streak: num(r.streak),
    parallel: num(r.parallel),
  }));
}

/**
 * A listed report's name and place; null when it is not listed. The place is by
 * list-price value, or by tokens for a report whose tools have no list price.
 */
export async function standing(id: string): Promise<{ name: string; rank: number; by: BoardMetric } | null> {
  if (!isReportId(id)) return null;
  const client = await db();
  const row = (await client.execute({ sql: 'SELECT name, cost, tokens FROM reports WHERE id = ?', args: [id] })).rows[0];
  if (!row || typeof row.name !== 'string') return null;
  const by: BoardMetric = num(row.cost) > 0 ? 'cost' : 'tokens';
  const ahead = await client.execute({
    sql: `SELECT COUNT(*) AS n FROM reports WHERE name IS NOT NULL AND ${by} > ?`,
    args: [num(row[by])],
  });
  return { name: row.name, rank: num(ahead.rows[0]?.n) + 1, by };
}
