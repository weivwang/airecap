import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { object } from './lines.js';
import type { ToolSessions, UsageRow } from './schema.js';

interface Usage {
  rows: UsageRow[];
  sessions: ToolSessions[];
  unpricedModels: string[];
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:\/\[\]-]{0,79}$/.test(value);
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function amount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function compare(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function reportFromCcusage(json: unknown): Usage {
  const root = object(json);
  const unpriced = new Set(list(object(root?.totals)?.unpricedModels).filter(validId));
  const rows = new Map<string, UsageRow>();
  for (const day of list(root?.daily)) {
    const daily = object(day);
    const date = daily?.period;
    if (!validDate(date)) continue;
    for (const entry of list(daily?.agents)) {
      const agent = object(entry);
      const tool = agent?.agent;
      if (!validId(tool)) continue;
      for (const item of list(agent?.modelBreakdowns)) {
        const breakdown = object(item);
        if (!breakdown) continue;
        const { modelName: model, inputTokens: input, outputTokens: output,
          cacheReadTokens: cacheRead, cacheCreationTokens: cacheWrite, cost } = breakdown;
        if (!validId(model) || !amount(input) || !amount(output) ||
            !amount(cacheRead) || !amount(cacheWrite) || !amount(cost)) continue;
        if (!(input || output || cacheRead || cacheWrite)) continue;

        const key = [date, tool, model].join('\0');
        const prev = rows.get(key);
        const row = {
          date, tool, model,
          input: (prev?.input ?? 0) + input,
          output: (prev?.output ?? 0) + output,
          cacheRead: (prev?.cacheRead ?? 0) + cacheRead,
          cacheWrite: (prev?.cacheWrite ?? 0) + cacheWrite,
          cost: unpriced.has(model) ? 0 : (prev?.cost ?? 0) + cost,
        };
        // Even two individually finite amounts can overflow when added.
        if ([row.input, row.output, row.cacheRead, row.cacheWrite, row.cost].every(amount)) {
          rows.set(key, row);
        }
      }
    }
  }

  const counts = new Map<string, number>();
  for (const entry of list(root?.session)) {
    const tool = object(entry)?.agent;
    if (validId(tool)) counts.set(tool, (counts.get(tool) ?? 0) + 1);
  }
  return {
    rows: [...rows.values()].sort((a, b) =>
      compare(a.date, b.date) || compare(a.tool, b.tool) || compare(a.model, b.model)),
    sessions: [...counts].sort(([a], [b]) => compare(a, b)).map(([tool, sessions]) => ({ tool, sessions })),
    unpricedModels: [...unpriced].sort(),
  };
}

function ccusageBin() {
  const require = createRequire(import.meta.url);
  const manifest = require.resolve('ccusage/package.json');
  return resolve(dirname(manifest), require(manifest).bin.ccusage);
}

interface Options {
  from: string;
  to: string;
  timezone: string;
  env: NodeJS.ProcessEnv;
  claudeRoots: string[];
}

export async function runCcusage(opts: Options): Promise<unknown> {
  const { from, to, timezone, claudeRoots } = opts;
  const env: NodeJS.ProcessEnv = { ...opts.env, DO_NOT_TRACK: '1' };
  if (claudeRoots.length) env.CLAUDE_CONFIG_DIR = claudeRoots.join(',');

  let code = 1;
  try {
    const child = spawn(process.execPath, [
      env.AI_WRAPPED_CCUSAGE_BIN || ccusageBin(),
      'daily', '--json', '--by-agent', '--sections', 'daily,session',
      '--since', from.replaceAll('-', ''), '--until', to.replaceAll('-', ''), '--timezone', timezone,
    ], { env, stdio: ['ignore', 'pipe', 'ignore'] });
    const [[exit], stdout] = await Promise.all([once(child, 'close'), buffer(child.stdout)]);
    code = exit ?? 1;
    if (code === 0) return JSON.parse(stdout.toString('utf8'));
  } catch {
    // Resolution, spawn and parse errors can contain paths or log content.
  }
  throw new Error(String(code));
}
