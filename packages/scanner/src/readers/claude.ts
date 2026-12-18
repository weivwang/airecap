import { readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import {
  distinctRoots, lines, modelId, object, scanFiles, timestamp, tokens, type Candidate, type JsonObject,
} from '../lines.js';
import type { Reader, ReadStats } from '../schema.js';

const markers = [Buffer.from('"cache_read_input_tokens"')];

function response(line: JsonObject, agentPath: string | null): Candidate | undefined {
  const message = object(line.message);
  const usage = object(message?.usage);
  if (!message || !usage || message.model === '<synthetic>') return;

  const creation = object(usage.cache_creation);
  const input = tokens(usage.input_tokens);
  const cacheRead = tokens(usage.cache_read_input_tokens);
  const cacheWrite = creation
    ? tokens(creation.ephemeral_5m_input_tokens)
    : tokens(usage.cache_creation_input_tokens);
  const cacheWrite1h = tokens(creation?.ephemeral_1h_input_tokens);
  const output = tokens(usage.output_tokens);
  if (!(input || cacheRead || cacheWrite || cacheWrite1h || output)) return;

  if (typeof line.sessionId !== 'string' || !line.sessionId) throw new Error();
  const sidechain = line.isSidechain === true;
  const agentId = sidechain && typeof line.agentId === 'string' ? line.agentId : null;
  const id = typeof message.id === 'string' && message.id &&
    typeof line.requestId === 'string' && line.requestId
    ? JSON.stringify([message.id, line.requestId]) : undefined;
  return {
    id,
    event: {
      ts: timestamp(line.timestamp),
      tool: 'claude-code',
      model: modelId(message.model, line.sessionId),
      tier: usage.speed === 'fast' ? 'fast' : 'standard',
      sessionKey: line.sessionId,
      subagent: agentPath !== null || sidechain,
      subagentKey: agentPath ?? agentId,
      input, cacheRead, cacheWrite, cacheWrite1h, output,
    },
  };
}

async function* readFile(path: string, stats: ReadStats) {
  const agentPath = path.includes(sep + 'subagents' + sep) ? path : null;
  let previousId: string | undefined;
  let pending: Candidate | undefined;
  for await (const line of lines(path, markers, stats)) {
    if (line.type !== 'assistant') continue;
    const message = object(line.message);
    if (!object(message?.usage)) continue;
    const id = typeof message?.id === 'string' ? message.id : undefined;
    if (pending && (!id || id !== previousId)) yield pending;
    previousId = id;
    pending = undefined;
    try {
      pending = response(line, agentPath);
    } catch {
      stats.skipped++;
    }
  }
  if (pending) yield pending;
}

export const claudeReader: Reader = {
  tool: 'claude-code',
  defaultRoots(env, home) {
    const roots = [
      ...(env.CLAUDE_CONFIG_DIR ?? '').split(',').map(path => path.trim()),
      join(home, '.claude'), join(home, '.config', 'claude'),
    ];
    let names: string[] = [];
    try {
      names = readdirSync(home);
    } catch {
      // Explicit and conventional roots are still usable.
    }
    for (const name of names.sort()) {
      if (!name.startsWith('.claude-')) continue;
      const root = join(home, name);
      try {
        if (statSync(join(root, 'projects')).isDirectory()) roots.push(root);
      } catch {
        // Unrelated sibling, or no accessible projects.
      }
    }
    return distinctRoots(roots);
  },
  read(roots, opts) {
    return scanFiles(roots, [
      { directory: 'projects', recursive: true, matches: name => name.endsWith('.jsonl') },
    ], opts, path => readFile(path, opts.stats));
  },
};
