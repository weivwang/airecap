import { basename, join } from 'node:path';
import {
  distinctRoots, lines, object, scanFiles, timestamp, type Candidate,
} from '../lines.ts';
import type { Reader, ReadStats, TimingEvent } from '../schema.ts';

const markers = [
  'token_usage_record', 'token_count', 'turn_context', 'session_meta', 'thread_settings_applied',
].map(type => Buffer.from(JSON.stringify(type)));

// If total_tokens is absent, compare the cumulative fields independent of
// property order. Only the previous comparison key survives between lines.
function totalKey(value: unknown): string {
  const total = object(value);
  if (!total) throw new Error();
  const fields = 'total_tokens' in total ? ['total_tokens'] : Object.keys(total).filter(k => k.endsWith('_tokens'));
  if (!fields.length) throw new Error();
  for (const key of fields) {
    const count = total[key];
    if (typeof count !== 'number' || !Number.isFinite(count) || count < 0) throw new Error();
  }
  return JSON.stringify(total, fields.filter(key => total[key] !== 0).sort());
}

function filenameId(path: string) {
  const stem = basename(path).replace(/\.jsonl(?:\.zst)?$/, '');
  return stem.match(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)?.[0] ??
    stem.replace(/^rollout-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-/, '');
}

async function* readFile(path: string, stats: ReadStats): AsyncGenerator<Candidate> {
  let sessionKey = filenameId(path);
  let subagent = false;
  let previous = '{}';
  let fallback: TimingEvent[] | undefined = [];

  function response(time: unknown): TimingEvent {
    return {
      ts: timestamp(time), tool: 'codex', sessionKey,
      subagent, subagentKey: subagent ? sessionKey : null,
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
      } else if (line.type === 'token_usage_record') {
        const id = typeof payload.response_id === 'string' && payload.response_id ? payload.response_id : undefined;
        yield { id, event: response(line.timestamp) };
      } else if (fallback && line.type === 'event_msg' && payload.type === 'token_count') {
        const info = object(payload.info);
        if (!info) continue;
        const total = totalKey(info.total_token_usage);
        if (total === previous) continue;
        previous = total;
        fallback.push(response(line.timestamp));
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
  label: 'Codex',
  defaultRoots(env, home) {
    return distinctRoots([env.CODEX_HOME ?? '', join(home, '.codex')]);
  },
  read(roots, opts) {
    return scanFiles(roots, [
      // Codex compresses older conversations where they lie, so both forms are found in `sessions` too.
      { directory: 'sessions', matches: name => /^rollout-.*\.jsonl(?:\.zst)?$/.test(name) },
      { directory: 'archived_sessions', depth: 0, matches: name => /^rollout-.*\.jsonl(?:\.zst)?$/.test(name) },
    ], opts, path => readFile(path, opts.stats));
  },
};
