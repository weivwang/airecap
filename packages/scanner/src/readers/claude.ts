import { readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import {
  distinctRoots, lines, object, scanFiles, timestamp, type Candidate, type JsonObject,
} from '../lines.ts';
import type { Reader, ReadStats } from '../schema.ts';

const markers = [Buffer.from('"cache_read_input_tokens"')];

function response(line: JsonObject, messageId: string | undefined, agentPath: string | null): Candidate {
  if (typeof line.sessionId !== 'string' || !line.sessionId) throw new Error();
  const sidechain = line.isSidechain === true;
  const agentId = sidechain && typeof line.agentId === 'string' ? line.agentId : null;
  const id = messageId &&
    typeof line.requestId === 'string' && line.requestId
    ? JSON.stringify([messageId, line.requestId]) : undefined;
  return {
    id,
    event: {
      ts: timestamp(line.timestamp),
      tool: 'claude',
      sessionKey: line.sessionId,
      subagent: agentPath !== null || sidechain,
      subagentKey: agentPath ?? agentId,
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
    if (!message || !object(message.usage)) continue;
    const id = typeof message.id === 'string' ? message.id : undefined;
    if (pending && (!id || id !== previousId)) yield pending;
    previousId = id;
    pending = undefined;
    if (message.model === '<synthetic>') continue;
    try {
      pending = response(line, id, agentPath);
    } catch {
      stats.skipped++;
    }
  }
  if (pending) yield pending;
}

export const claudeReader: Reader = {
  tool: 'claude',
  label: 'Claude Code',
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
      { directory: 'projects', matches: name => name.endsWith('.jsonl') },
    ], opts, path => readFile(path, opts.stats));
  },
};
