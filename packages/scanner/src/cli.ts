#!/usr/bin/env node
import { statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { aggregateRhythm } from './aggregate.js';
import { reportFromCcusage, runCcusage, validDate } from './ccusage.js';
import { distinctRoots } from './lines.js';
import { readers } from './readers/index.js';
import { SCHEMA_VERSION, type Reader, type UsageReport } from './schema.js';

class CliError extends Error {}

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
    if (seen.has(token.name)) throw new CliError('Repeated flag --' + token.name);
    seen.add(token.name);
  }
  return values;
}

function windowFor({ year, from, to }: ReturnType<typeof flags>) {
  const now = new Date();
  const current = String(now.getFullYear());
  const today = [current, String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  if (from !== undefined || to !== undefined) {
    if (year !== undefined || !from || !to || !validDate(from) || !validDate(to) || from > to) {
      throw new CliError('Use --from and --to together in YYYY-MM-DD order, without --year.');
    }
  } else {
    year ??= current;
    if (!/^\d{4}$/.test(year) || year === '0000' || year > current) {
      throw new CliError('Use --year with a four-digit year through the current year.');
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

function isDirectory(path: string) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function accepts(reader: Reader, root: string) {
  const dirs = reader.tool === 'claude' ? ['projects'] : ['sessions', 'archived_sessions'];
  return root && dirs.some(dir => isDirectory(join(root, dir)));
}

async function main() {
  const options = flags();
  const { from, to, since, until } = windowFor(options);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const scans = readers.map(reader => ({
    reader,
    name: reader.tool === 'claude' ? 'Claude Code' : 'Codex',
    roots: reader.defaultRoots(process.env, homedir()),
    stats: { files: 0, skipped: 0 },
    responses: 0,
  }));
  for (const dir of options.dir ?? []) {
    let accepted = false;
    for (const scan of scans) {
      if (accepts(scan.reader, dir)) {
        scan.roots.push(dir);
        accepted = true;
      }
    }
    if (!accepted) throw new CliError('Unrecognized --dir ' + JSON.stringify(dir));
  }

  const claudeRoots = distinctRoots(scans
    .filter(scan => scan.reader.tool === 'claude')
    .flatMap(scan => scan.roots)
    .filter(isDirectory));
  const numbers = new Intl.NumberFormat('en-US');
  const tty = process.stderr.isTTY;
  let failed = false;
  async function* events() {
    for (const scan of scans) {
      const { reader, name, roots, stats } = scan;
      let lastUpdate = 0;
      for await (const event of reader.read(roots, {
        since, until, stats,
        onProgress(done, total) {
          if (failed || !tty || (done < total && Date.now() - lastUpdate < 80)) return;
          lastUpdate = Date.now();
          process.stderr.write(`\r\x1b[2KScanning ${name}  ${numbers.format(done)} / ${numbers.format(total)} files`);
        },
      })) {
        if (failed) return;
        scan.responses++;
        yield event;
      }
      if (failed) return;
      if (tty) process.stderr.write('\r\x1b[2K');
    }
  }

  const [usage, rhythm] = await Promise.all([
    runCcusage({ from, to, timezone, env: process.env, claudeRoots }).then(reportFromCcusage, error => {
      failed = true;
      if (tty) process.stderr.write('\r\x1b[2K');
      throw new CliError(`Could not read usage (ccusage exit ${error.message}).`);
    }),
    aggregateRhythm(events(), { timezone, from, to }),
  ]);
  const report: UsageReport = {
    schema: SCHEMA_VERSION, generatedAt: new Date().toISOString(), timezone, range: { from, to },
    ...usage, rhythm, skipped: scans.reduce((sum, scan) => sum + scan.stats.skipped, 0),
  };

  // Wait for both sources before printing summaries. A failed scan has one diagnostic.
  for (const { name, stats, responses } of scans) {
    process.stderr.write(`${name}  ${numbers.format(stats.files)} files, ${numbers.format(responses)} responses\n`);
  }
  const tools = new Set(usage.sessions.map(entry => entry.tool));
  const days = new Set<string>();
  for (const row of usage.rows) {
    tools.add(row.tool);
    days.add(row.date);
  }
  process.stderr.write(`Usage  ${numbers.format(tools.size)} tools, ${numbers.format(days.size)} days\n`);
  const json = JSON.stringify(report, null, options.pretty ? 2 : undefined) + '\n';
  if (options.out === undefined) {
    process.stdout.write(json);
  } else {
    try {
      await writeFile(options.out, json);
    } catch {
      throw new CliError('Cannot write --out file.');
    }
  }
}

main().catch(error => {
  // Node errors can quote paths or input. Only surface our own diagnostics.
  process.stderr.write((error instanceof CliError ? error.message : 'Invalid arguments.') + '\n');
  process.exitCode = 1;
});
