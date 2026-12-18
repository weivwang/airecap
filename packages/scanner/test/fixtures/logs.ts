import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { TestContext } from 'node:test';
import type { Reader, TimingEvent } from '../../src/schema.ts';

export const project = 'private-project-sentinel';
export const secret = 'private-prompt-sentinel';
export const session = 'abcdef00-1111-2222-3333-444444444444';
export const ts = '2024-06-03T05:03:00.000Z';
export const conversation = `projects/${project}/${session}.jsonl`;
export const rollout = `rollout-2024-06-03T05-03-00-${session}.jsonl`;
export const active = 'sessions/2024/06/03/' + rollout;
export const archived = 'archived_sessions/' + rollout;

export function fixture(t: TestContext) {
  const home = mkdtempSync(fileURLToPath(new URL('./scanner-', import.meta.url)));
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

export function claude(id: string | undefined, offset = 0, model = 'claude-test') {
  return {
    type: 'assistant', timestamp: new Date(Date.parse(ts) + offset).toISOString(),
    sessionId: session, requestId: 'req-' + id,
    message: { id, model, content: secret, usage: { cache_read_input_tokens: 4 } },
  };
}

export function buddy(id: string, timestamp = Date.parse(ts)) {
  return {
    id, timestamp, type: 'message', role: 'assistant', sessionId: session,
    cwd: secret, content: [{ text: secret }], message: { text: secret },
    providerData: {
      model: 'default-model', traceId: secret,
      rawUsage: {
        prompt_tokens: 34, completion_tokens: 8, prompt_cache_hit_tokens: 11,
        prompt_tokens_details: { cached_tokens: 22 }, prompt_cache_write_tokens: 5,
        cache_read_input_tokens: 0, credit: 1.25,
      },
      usage: { inputTokens: 88, outputTokens: 77, inputTokensDetails: [{ cached_tokens: 33 }] },
    },
  };
}

export function codex(type: string, payload: object, offset = 0) {
  return { timestamp: new Date(Date.parse(ts) + offset).toISOString(), type, payload };
}

export function record(id: string, offset = 0) {
  return codex('token_usage_record', { response_id: id, session_id: session }, offset);
}

export function count(total: number, offset = 0) {
  return codex('event_msg', {
    type: 'token_count', info: { total_token_usage: { total_tokens: total } },
  }, offset);
}

export async function read(reader: Reader, roots: string[], since = 0, until = Infinity) {
  const stats = { files: 0, skipped: 0 };
  const events: TimingEvent[] = [];
  const progress: number[][] = [];
  for await (const event of reader.read(roots, {
    since, until, stats, onProgress: (done, total) => progress.push([done, total]),
  })) events.push(event);
  return { events, stats, progress };
}
