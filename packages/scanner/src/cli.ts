#!/usr/bin/env node
import { statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { aggregate } from './aggregate.js';
import { readers } from './readers/index.js';
import type { Reader, ReadStats } from './schema.js';

class FlagError extends Error {}

function flags() {
  const { values, tokens } = parseArgs({
    options: {
      year: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
      dir: { type: 'string', multiple: true }, out: { type: 'string' }, pretty: { type: 'boolean' },
    },
    tokens: true,
  });
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== 'option' || token.name === 'dir') continue;
    if (seen.has(token.name)) throw new FlagError('Repeated flag --' + token.name);
    seen.add(token.name);
  }
  return values;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}

function windowFor({ year, from, to }: ReturnType<typeof flags>) {
  const now = new Date();
  const current = String(now.getFullYear());
  const today = [current, String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  if (from !== undefined || to !== undefined) {
    if (year !== undefined || !from || !to || !validDate(from) || !validDate(to) || from > to) {
      throw new FlagError('Use --from and --to together in YYYY-MM-DD order, without --year.');
    }
  } else {
    year ??= current;
    if (!/^\d{4}$/.test(year) || year === '0000' || year > current) {
      throw new FlagError('Use --year with a four-digit year through the current year.');
    }
    from = year + '-01-01';
    to = year === current ? today : year + '-12-31';
  }

  // The CLI uses the machine's local zone. Advance a calendar day across DST.
  const since = new Date(from + 'T00:00:00').getTime();
  const end = new Date(to + 'T00:00:00');
  end.setDate(end.getDate() + 1);
  return { from, to, since, until: end.getTime() };
}

function accepts(reader: Reader, root: string) {
  const dirs = reader.tool === 'claude-code' ? ['projects'] : ['sessions', 'archived_sessions'];
  return root && dirs.some(dir => {
    try {
      return statSync(join(root, dir)).isDirectory();
    } catch {
      return false;
    }
  });
}

async function main() {
  const options = flags();
  const { from, to, since, until } = windowFor(options);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const scans = readers.map(reader => ({
    reader,
    name: reader.tool === 'claude-code' ? 'Claude Code' : 'Codex',
    roots: reader.defaultRoots(process.env, homedir()),
    stats: { files: 0, skipped: 0 } as ReadStats,
  }));
  for (const dir of options.dir ?? []) {
    let accepted = false;
    for (const scan of scans) {
      if (accepts(scan.reader, dir)) {
        scan.roots.push(dir);
        accepted = true;
      }
    }
    if (!accepted) throw new FlagError('Unrecognized --dir ' + JSON.stringify(dir));
  }

  const numbers = new Intl.NumberFormat('en-US');
  const tty = process.stderr.isTTY;
  async function* events() {
    for (const { reader, name, roots, stats } of scans) {
      let count = 0;
      let lastUpdate = 0;
      for await (const event of reader.read(roots, {
        since, until, stats,
        onProgress(done, total) {
          if (!tty || (done < total && Date.now() - lastUpdate < 80)) return;
          lastUpdate = Date.now();
          process.stderr.write(`\r\x1b[2KScanning ${name}  ${numbers.format(done)} / ${numbers.format(total)} files`);
        },
      })) {
        count++;
        yield event;
      }
      if (tty) process.stderr.write('\r\x1b[2K');
      process.stderr.write(`${name}  ${numbers.format(stats.files)} files, ${numbers.format(count)} responses\n`);
    }
  }

  const report = await aggregate(events(), {
    timezone, from, to,
    get generatedAt() { return new Date().toISOString(); },
    skipped: () => scans.reduce((sum, scan) => sum + scan.stats.skipped, 0),
  });
  const json = JSON.stringify(report, null, options.pretty ? 2 : undefined) + '\n';
  if (options.out === undefined) {
    process.stdout.write(json);
  } else {
    try {
      await writeFile(options.out, json);
    } catch {
      throw new FlagError('Cannot write --out file.');
    }
  }
}

main().catch(error => {
  // Node errors can quote paths or input. Only surface our own diagnostics.
  process.stderr.write((error instanceof FlagError ? error.message : 'Invalid arguments.') + '\n');
  process.exitCode = 1;
});
