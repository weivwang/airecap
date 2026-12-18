import { createReadStream, realpathSync } from 'node:fs';
import { open, readdir, stat, type FileHandle } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Readable, type Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import * as zlib from 'node:zlib';
import type { ReadOptions, ReadStats, TimingEvent } from './schema.ts';

const chunkSize = 1024 * 1024;
const concurrency = 8;

// @types/node 20 predates zstd.
const { createZstdDecompress } = zlib as typeof zlib & {
  createZstdDecompress?: (options: { chunkSize: number }) => Transform;
};

export function rootKey(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path); // Conventional homes needn't exist.
  }
}

export function distinctRoots(paths: string[]): string[] {
  const roots = new Map<string, string>();
  for (const path of paths) {
    if (!path) continue;
    const key = rootKey(path);
    if (!roots.has(key)) roots.set(key, path);
  }
  return [...roots.values()];
}

export type JsonObject = Record<string, unknown>;

export function object(value: unknown): JsonObject | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as JsonObject;
}

export function timestamp(value: unknown): number {
  const ts = typeof value === 'string' ? Date.parse(value) : NaN;
  if (!Number.isFinite(ts)) throw new Error();
  return ts;
}

function parse(line: Buffer, stats: ReadStats): JsonObject | undefined {
  try {
    const record = object(JSON.parse(line.toString('utf8')));
    if (record) return record;
  } catch {
    // A JSON error can contain log text. Never propagate its message.
  }
  stats.skipped++;
}

// Even without a marker, count obviously broken records without decoding the
// text. Unrelated, well-framed objects still skip JSON.parse entirely.
function brokenRecord(line: Buffer): boolean {
  let start = 0;
  let end = line.length - 1;
  while (start <= end && line[start]! <= 0x20) start++;
  while (end >= start && line[end]! <= 0x20) end--;
  return start <= end && (line[start] !== 0x7b || line[end] !== 0x7d);
}

// A marker can occur at the very end of a huge line. For seekable input we
// can discard an unmatched prefix and fetch it again only in that rare case.
async function readRange(file: FileHandle, start: number, length: number) {
  const line = Buffer.allocUnsafe(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await file.read(line, offset, length - offset, start + offset);
    if (!bytesRead) throw new Error();
    offset += bytesRead;
  }
  return line;
}

async function* split(chunks: AsyncIterable<Buffer>, markers: Buffer[], stats: ReadStats, file?: FileHandle) {
  const matches = (part: Buffer) => markers.some(marker => part.indexOf(marker) !== -1);
  const overlap = Math.max(...markers.map(marker => marker.length)) - 1;
  const fragments: Buffer[] = [];
  let tail: Buffer = Buffer.alloc(0);
  let position = 0;
  let length = 0;
  let matched = false;
  let discarded = false;

  async function finishLine() {
    if (!matched) {
      if (fragments.length === 1 && brokenRecord(fragments[0]!)) stats.skipped++;
      return;
    }
    const line = discarded ? await readRange(file!, position, length) : Buffer.concat(fragments, length);
    return parse(line, stats);
  }

  for await (const chunk of chunks) {
    let start = 0;
    while (start < chunk.length) {
      const end = chunk.indexOf(0x0a, start);
      const part = chunk.subarray(start, end < 0 ? chunk.length : end);
      if (!length && end >= 0) {
        // Most lines fit in one chunk. No copy, decoding or async work on misses.
        if (matches(part)) {
          const record = parse(part, stats);
          if (record) yield record;
        } else if (brokenRecord(part)) {
          stats.skipped++;
        }
        position += part.length + 1;
      } else {
        length += part.length;
        if (!matched) {
          const boundary = Buffer.concat([tail, part.subarray(0, overlap)]);
          matched = matches(part) || matches(boundary);
          tail = (part.length >= overlap ? part : boundary).subarray(-overlap);
        }
        if (file && !matched && length > 4 * chunkSize) {
          discarded = true;
          fragments.length = 0;
        }
        if (!discarded) fragments.push(part);
        if (end < 0) break;
        const record = await finishLine();
        position += length + 1;
        length = 0;
        matched = discarded = false;
        tail = Buffer.alloc(0);
        fragments.length = 0;
        if (record) yield record;
      }
      start = end + 1;
    }
  }
  if (length) {
    const record = await finishLine();
    if (record) yield record;
  }
}

export async function* lines(path: string, markers: Buffer[], stats: ReadStats) {
  const compressed = path.endsWith('.zst');
  if (compressed && typeof createZstdDecompress !== 'function') {
    stats.skipped++;
    return;
  }
  if (!compressed) {
    const file = await open(path, 'r');
    try {
      const chunks = file.createReadStream({ highWaterMark: chunkSize, autoClose: false });
      yield* split(chunks, markers, stats, file);
    } finally {
      await file.close();
    }
    return;
  }

  const decoder = createZstdDecompress!({ chunkSize });
  const input = createReadStream(path, { highWaterMark: chunkSize });
  // pipeline forwards input errors to the decoder, whose iterator surfaces them.
  const finished = pipeline(input, decoder).catch(() => {});
  try {
    yield* split(decoder, markers, stats);
  } finally {
    decoder.destroy();
    await finished;
  }
}

export interface Candidate {
  event: TimingEvent;
  id?: string;
}

interface Source {
  directory: string;
  matches: (name: string) => boolean;
  /** Exact number of subdirectories to descend, or unlimited when omitted. */
  depth?: number;
}

export function sourceFiles(root: string, source: Source, stats: ReadStats) {
  return discover(join(root, source.directory), source, stats, 0);
}

async function* discover(dir: string, source: Source, stats: ReadStats, depth: number): AsyncGenerator<string> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') stats.skipped++;
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory() && (source.depth === undefined || depth < source.depth)) {
      yield* discover(join(dir, entry.name), source, stats, depth + 1);
    } else if (entry.isFile() && (source.depth === undefined || depth === source.depth) && source.matches(entry.name)) {
      yield join(dir, entry.name);
    }
  }
}

// Prefetch a bounded number of responses from each file. Consume in root/file
// order so faster reads cannot win a duplicate, even for huge conversations.
export async function* scanFiles(
  roots: string[], sources: Source[], opts: ReadOptions,
  readFile: (path: string) => AsyncIterable<Candidate>,
): AsyncGenerator<TimingEvent> {
  const paths: string[] = [];
  for (const root of distinctRoots(roots)) {
    for (const source of sources) {
      const files: string[] = [];
      for await (const path of sourceFiles(root, source, opts.stats)) files.push(path);
      files.sort();
      for (const path of files) paths.push(path);
    }
  }

  async function* scan(path: string) {
    try {
      if ((await stat(path)).mtimeMs < opts.since) return;
      opts.stats.files++;
      yield* readFile(path);
    } catch {
      opts.stats.skipped++;
    }
  }

  const pending: Readable[] = [];
  const seen = new Set<string>();
  let next = 0;
  try {
    for (let done = 0; done < paths.length; done++) {
      while (next < paths.length && pending.length < concurrency) {
        const stream = Readable.from(scan(paths[next++]!), { highWaterMark: 256 });
        stream.read(0); // Start filling this stream before consuming it.
        pending.push(stream);
      }
      for await (const { event, id } of pending[0]! as AsyncIterable<Candidate>) {
        if (event.ts < opts.since || event.ts >= opts.until) continue;
        if (id !== undefined) {
          if (seen.has(id)) continue;
          seen.add(id);
        }
        yield event;
      }
      pending.shift();
      opts.onProgress?.(done + 1, paths.length);
    }
  } finally {
    for (const stream of pending) stream.destroy();
  }
}
