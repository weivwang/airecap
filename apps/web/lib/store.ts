import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createClient, type Client } from '@libsql/client';
import type { UsageReport } from '@scanner/schema';
import { parseReport } from '@scanner/validate';

/**
 * Where reports are kept: one row per upload, holding the validated report and nothing else.
 * A report is numbers, dates, tool ids and model ids (see the schema); there is no column that
 * could hold anything about a conversation, an uploader or their machine.
 */

/** A local SQLite file when no database is configured, so the site runs with no setup. */
const LOCAL_URL = 'file:.data/reports.db';

const ID_ALPHABET = '0123456789abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
/** 12 characters of a 59-letter alphabet: about 70 bits, so a link cannot be guessed. */
const ID_LENGTH = 12;

let ready: Promise<Client> | undefined;

function db(): Promise<Client> {
  ready ??= (async () => {
    const url = process.env.DATABASE_URL ?? LOCAL_URL;
    if (url === LOCAL_URL) mkdirSync('.data', { recursive: true });
    const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
    await client.execute(
      'CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, report TEXT NOT NULL)',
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

/** Stores a report that has already passed `parseReport` and returns its id. */
export async function saveReport(report: UsageReport): Promise<string> {
  const id = newId();
  await (await db()).execute({
    sql: 'INSERT INTO reports (id, created_at, report) VALUES (?, ?, ?)',
    args: [id, new Date().toISOString(), JSON.stringify(report)],
  });
  return id;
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
