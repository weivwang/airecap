import { basename, join } from 'node:path';
import {
  distinctRoots, lines, modelId, object, scanFiles, timestamp, tokens, type Candidate, type JsonObject,
} from '../lines.js';
import type { Reader, ReadStats, Tier, UsageEvent } from '../schema.js';

const markers = [
  'token_usage_record', 'token_count', 'turn_context', 'session_meta', 'thread_settings_applied',
].map(type => Buffer.from(JSON.stringify(type)));

function counters(value: unknown) {
  const usage = object(value);
  if (!usage) throw new Error();
  return {
    input: tokens(usage.input_tokens),
    cacheRead: tokens(usage.cached_input_tokens),
    cacheWrite: tokens(usage.cache_write_input_tokens),
    output: tokens(usage.output_tokens),
    reasoning: tokens(usage.reasoning_output_tokens),
    total: tokens(usage.total_tokens),
  };
}

type Counters = ReturnType<typeof counters>;
const fields = Object.keys(counters({})) as (keyof Counters)[];

function difference(total: Counters, previous: Counters, info: JsonObject): Counters | undefined {
  const delta = { ...total };
  let changed = false;
  for (const field of fields) {
    delta[field] -= previous[field];
    if (delta[field] < 0) return counters(info.last_token_usage);
    if (delta[field]) changed = true;
  }
  return changed ? delta : undefined;
}

function filenameId(path: string) {
  const stem = basename(path).replace(/\.jsonl(?:\.zst)?$/, '');
  return stem.match(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)?.[0] ??
    stem.replace(/^rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-/, '');
}

async function* readFile(path: string, stats: ReadStats): AsyncGenerator<Candidate> {
  let sessionKey = filenameId(path);
  let subagent = false;
  let model = 'unknown';
  let tier: Tier = 'standard';
  let previous = counters({});
  let fallback: UsageEvent[] | undefined = [];

  function response(time: unknown, name: unknown, usage: Counters): UsageEvent {
    const { cacheRead, cacheWrite, output } = usage;
    return {
      ts: timestamp(time), tool: 'codex', model: modelId(name, sessionKey), tier, sessionKey,
      subagent, subagentKey: subagent ? sessionKey : null,
      input: Math.max(0, usage.input - cacheRead - cacheWrite),
      cacheRead, cacheWrite, cacheWrite1h: 0, output,
    };
  }

  for await (const line of lines(path, markers, stats)) {
    if (line.type === 'token_usage_record') fallback = undefined;
    try {
      const payload = object(line.payload);
      if (!payload) {
        if (line.type === 'token_usage_record') stats.skipped++;
        continue;
      }
      if (line.type === 'session_meta') {
        if (typeof payload.id === 'string' && payload.id) sessionKey = payload.id;
        const source = object(payload.source);
        subagent = !!source && 'subagent' in source;
      } else if (line.type === 'turn_context') {
        if (typeof payload.model === 'string' && payload.model) model = payload.model;
      } else if (line.type === 'token_usage_record') {
        const id = typeof payload.response_id === 'string' && payload.response_id ? payload.response_id : undefined;
        yield { id, event: response(line.timestamp, payload.model, counters(payload.usage)) };
      } else if (line.type === 'event_msg' && payload.type === 'thread_settings_applied') {
        const settings = object(payload.thread_settings);
        if (typeof settings?.model === 'string' && settings.model) model = settings.model;
        tier = settings?.service_tier === 'priority' ? 'fast' : 'standard';
      } else if (fallback && line.type === 'event_msg' && payload.type === 'token_count') {
        const info = object(payload.info);
        if (!info) continue;
        const total = counters(info.total_token_usage);
        const before = previous;
        previous = total;
        const delta = difference(total, before, info);
        if (delta) fallback.push(response(line.timestamp, model, delta));
      }
    } catch {
      stats.skipped++;
    }
  }

  if (fallback) {
    for (const event of fallback) yield { event };
  }
}

export const codexReader: Reader = {
  tool: 'codex',
  defaultRoots(env, home) {
    return distinctRoots([env.CODEX_HOME ?? '', join(home, '.codex')]);
  },
  read(roots, opts) {
    return scanFiles(roots, [
      { directory: 'sessions', recursive: true, matches: name => /^rollout-.*\.jsonl$/.test(name) },
      { directory: 'archived_sessions', recursive: false, matches: name => /^rollout-.*\.jsonl(?:\.zst)?$/.test(name) },
    ], opts, path => readFile(path, opts.stats));
  },
};
