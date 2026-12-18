import { basename, join } from 'node:path';
import {
  lines, object, scanFiles, sourceFiles, type Candidate, type JsonObject,
} from '../lines.ts';
import type { Reader, ReadStats, TimingEvent } from '../schema.ts';
import { validId } from '../validate.ts';

type BuddyTool = 'codebuddy' | 'workbuddy';
const source = { directory: 'projects', depth: 1, matches: (name: string) => name.endsWith('.jsonl') };
const markers = [Buffer.from('"providerData"')];
const probeMarkers = [...markers, Buffer.from('"cache_read_input_tokens"')];

// Claude and both Buddy apps use projects/. Identify the format before passing
// an extra root to a reader or to ccusage as a Claude configuration directory.
export async function isBuddyHome(root: string): Promise<boolean> {
  const stats = { files: 0, skipped: 0 };
  for await (const path of sourceFiles(root, source, stats)) {
    try {
      for await (const line of lines(path, probeMarkers, stats)) {
        if (line.type === 'assistant') return false;
        if (line.type === 'message' && line.role === 'assistant' && object(line.providerData)) return true;
      }
    } catch {
      // Try the next conversation. The reader accounts for unreadable files.
    }
  }
  return false;
}

function count(value: unknown): number {
  if (value == null) return 0;
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new Error();
  return value;
}

function usageOf(data: JsonObject): TimingEvent['usage'] {
  const raw = object(data.rawUsage);
  const usage = object(data.usage);
  const prompt = count(raw?.prompt_tokens ?? usage?.inputTokens);
  const output = count(raw?.completion_tokens ?? usage?.outputTokens);
  if (!prompt && !output) return;

  const details = usage?.inputTokensDetails;
  const hits = count(raw?.prompt_cache_hit_tokens)
    || count(object(raw?.prompt_tokens_details)?.cached_tokens)
    || count(Array.isArray(details) ? object(details[0])?.cached_tokens : undefined);
  const cacheRead = Math.min(hits, prompt);
  const cacheWrite = Math.min(count(raw?.prompt_cache_write_tokens), prompt - cacheRead);
  return {
    model: validId(data.model) ? data.model : 'unknown',
    input: prompt - cacheRead - cacheWrite, output, cacheRead, cacheWrite,
  };
}

async function* readFile(tool: BuddyTool, path: string, stats: ReadStats): AsyncGenerator<Candidate> {
  const fileSession = basename(path);
  for await (const line of lines(path, markers, stats)) {
    if (line.type !== 'message' || line.role !== 'assistant') continue;
    const data = object(line.providerData);
    if (!data) continue;
    try {
      const usage = usageOf(data);
      if (!usage) continue;
      const ts = count(line.timestamp);
      if (line.timestamp == null || ts > 8_640_000_000_000_000) throw new Error();
      const sessionKey = typeof line.sessionId === 'string' ? line.sessionId : fileSession;
      const id = typeof line.id === 'string' ? 'id:' + line.id : 'time:' + JSON.stringify([sessionKey, ts]);
      yield {
        id,
        event: { ts, tool, sessionKey, subagent: false, subagentKey: null, usage },
      };
    } catch {
      stats.skipped++;
    }
  }
}

function buddyReader(tool: BuddyTool, label: string, defaultRoots: Reader['defaultRoots']): Reader {
  return {
    tool, label, defaultRoots,
    read(roots, opts) {
      return scanFiles(roots, [source], opts, path => readFile(tool, path, opts.stats));
    },
  };
}

export const codebuddyReader = buddyReader('codebuddy', 'CodeBuddy', (env, home) =>
  [env.CODEBUDDY_CONFIG_DIR || join(home, '.codebuddy')]);

export const workbuddyReader = buddyReader('workbuddy', 'WorkBuddy', (_env, home) =>
  [join(home, '.workbuddy-ai')]);
