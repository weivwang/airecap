import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import type { Reader, UsageEvent } from '../../src/schema.js';

export const project = 'private-project-sentinel';
export const secret = 'private-prompt-sentinel';
export const session = 'abcdef00-1111-2222-3333-444444444444';
export const ts = '2024-06-03T05:03:00.000Z';
export const conversation = `projects/${project}/${session}.jsonl`;
export const rollout = `rollout-2024-06-03T05-03-00-${session}.jsonl`;
export const active = 'sessions/2024/06/03/' + rollout;
export const archived = 'archived_sessions/' + rollout;

export function fixture(t: TestContext) {
  const home = mkdtempSync(join(tmpdir(), 'scanner-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  function write(name: string, contents: (object | string)[] | Buffer) {
    const path = join(home, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.isBuffer(contents) ? contents :
      contents.map(line => typeof line === 'string' ? line : JSON.stringify(line)).join('\n'));
    return path;
  }
  return { home, write };
}

export function claude(id: string | undefined, output = 2, model = 'claude-test') {
  return {
    type: 'assistant', timestamp: ts, sessionId: session, requestId: 'req-' + id,
    message: {
      id, model, content: secret,
      usage: {
        input_tokens: 3, cache_read_input_tokens: 4, cache_creation_input_tokens: 11,
        output_tokens: output, speed: 'fast',
      },
    },
  };
}

export function codex(type: string, payload: object, timestamp = ts) {
  return { timestamp, type, payload };
}

export function record(id: string, model = 'gpt-test') {
  return codex('token_usage_record', {
    response_id: id, model, session_id: session,
    usage: {
      input_tokens: 40, cached_input_tokens: 15, cache_write_input_tokens: 5,
      output_tokens: 10, reasoning_output_tokens: 7, total_tokens: 50,
    },
  });
}

export function settings(tier: string) {
  return codex('event_msg', {
    type: 'thread_settings_applied', thread_settings: { model: 'from-settings', service_tier: tier },
  });
}

export function count(input: number, cached: number, output: number, last?: object) {
  return codex('event_msg', {
    type: 'token_count',
    info: {
      total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output },
      last_token_usage: last,
    },
  });
}

export async function read(reader: Reader, roots: string[], since = 0, until = Infinity) {
  const stats = { files: 0, skipped: 0 };
  const events: UsageEvent[] = [];
  const progress: number[][] = [];
  for await (const event of reader.read(roots, {
    since, until, stats, onProgress: (done, total) => progress.push([done, total]),
  })) events.push(event);
  return { events, stats, progress };
}
