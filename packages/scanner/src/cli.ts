#!/usr/bin/env node
import { statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { aggregateRhythm } from './aggregate.ts';
import { reportFromCcusage, runCcusage } from './ccusage.ts';
import { collectExtraUsage, mergeUsage } from './extra-usage.ts';
import { distinctRoots, rootKey } from './lines.ts';
import { messages } from './messages.ts';
import { isBuddyHome } from './readers/codebuddy.ts';
import { readers } from './readers/index.ts';
import { SCHEMA_VERSION, type UsageReport } from './schema.ts';
import { DEFAULT_SITE, httpUrl } from './site.ts';
import { openInBrowser, UploadError, uploadReport } from './upload.ts';
import { validDate } from './validate.ts';

class CliError extends Error {}

function flags() {
  const { values, tokens } = parseArgs({
    options: {
      year: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
      dir: { type: 'string', multiple: true }, out: { type: 'string' }, pretty: { type: 'boolean' },
      json: { type: 'boolean' }, yes: { type: 'boolean' }, 'no-open': { type: 'boolean' },
      site: { type: 'string' },
    },
    tokens: true,
  });
  const seen = new Set<string>();
  for (const token of tokens) {
    if (token.kind !== 'option' || token.name === 'dir') continue;
    if (seen.has(token.name)) throw new CliError('Repeated flag --' + token.name);
    seen.add(token.name);
  }
  if (values.json && values.out !== undefined) throw new CliError('Choose either --json or --out.');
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

async function toolsForRoot(root: string, buddyHomes: Map<string, string>) {
  const tools = new Set<string>();
  if (!root) return tools;
  if (isDirectory(join(root, 'sessions')) || isDirectory(join(root, 'archived_sessions'))) {
    tools.add('codex');
  }
  if (isDirectory(join(root, 'projects'))) {
    if (await isBuddyHome(root)) {
      // Both apps use the same format. Prefer a known home over a name
      // hint and keep aliases of a home assigned to the same reader.
      const key = rootKey(root);
      const tool = buddyHomes.get(key) ?? (/workbuddy/i.test(basename(key)) ? 'workbuddy' : 'codebuddy');
      buddyHomes.set(key, tool);
      tools.add(tool);
    } else {
      tools.add('claude');
    }
  }
  return tools;
}

async function confirmUpload(prompt: string) {
  const input = createInterface({ input: process.stdin, output: process.stderr, prompt });
  try {
    input.prompt();
    for await (const answer of input) return /^(?:y|yes)?$/i.test(answer);
    return false;
  } finally {
    input.close();
  }
}

/** `tools` and `days` count what the person used: the scanned range itself is mostly empty days. */
async function share(report: UsageReport, options: ReturnType<typeof flags>, tools: number, days: number) {
  const text = messages(process.env);
  const site = options.site ?? process.env.AI_WRAPPED_SITE ?? DEFAULT_SITE;
  if (!httpUrl(site)) throw new CliError(text.invalidSite);
  const manifest = text.manifest({ days, tools, rhythm: report.rhythm !== null });
  process.stderr.write(manifest + '\n');
  if (!options.yes) {
    if (!process.stdin.isTTY || !process.stderr.isTTY) {
      process.stderr.write(text.nonInteractive + '\n');
      return;
    }
    if (!await confirmUpload(text.prompt)) {
      process.stderr.write(text.cancelled + '\n');
      return;
    }
  }

  try {
    const { url } = await uploadReport(report, site);
    process.stdout.write(url + '\n');
    if (!options['no-open']) openInBrowser(url);
  } catch (error) {
    if (error instanceof UploadError && error.reason === 'validation') {
      throw new CliError('Internal error: report failed validation.');
    }
    throw new CliError(text.failure(error instanceof UploadError ? error.status : 'network'));
  }
}

async function main() {
  const options = flags();
  const { from, to, since, until } = windowFor(options);
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const scans = readers.map(reader => ({
    reader,
    roots: reader.defaultRoots(process.env, homedir()),
    stats: { files: 0, skipped: 0 },
    responses: 0,
  }));
  const buddyHomes = new Map<string, string>();
  for (const { reader, roots } of scans) {
    if (reader.tool === 'codebuddy' || reader.tool === 'workbuddy') {
      for (const root of roots) buddyHomes.set(rootKey(root), reader.tool);
    }
  }
  for (const dir of options.dir ?? []) {
    const tools = await toolsForRoot(dir, buddyHomes);
    if (!tools.size) throw new CliError('Unrecognized --dir.');
    for (const scan of scans) {
      if (tools.has(scan.reader.tool)) scan.roots.push(dir);
    }
  }

  const claudeRoots = distinctRoots(scans
    .filter(scan => scan.reader.tool === 'claude')
    .flatMap(scan => scan.roots)
    .filter(isDirectory));
  const numbers = new Intl.NumberFormat('en-US');
  const tty = process.stderr.isTTY;
  const extra = collectExtraUsage(timezone, from, to);
  let failed = false;
  async function* events() {
    for (const scan of scans) {
      const { reader, roots, stats } = scan;
      let lastUpdate = 0;
      for await (const event of reader.read(roots, {
        since, until, stats,
        onProgress(done, total) {
          if (failed || !tty || (done < total && Date.now() - lastUpdate < 80)) return;
          lastUpdate = Date.now();
          process.stderr.write(`\r\x1b[2KScanning ${reader.label}  ${numbers.format(done)} / ${numbers.format(total)} files`);
        },
      })) {
        if (failed) return;
        scan.responses++;
        extra.add(event);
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
    ...mergeUsage(usage, extra.result()), rhythm, skipped: scans.reduce((sum, scan) => sum + scan.stats.skipped, 0),
  };

  // Wait for both sources before printing summaries. A failed scan has one diagnostic.
  for (const { reader, stats, responses } of scans) {
    // A tool that is not installed has nothing to say.
    if (!stats.files) continue;
    process.stderr.write(`${reader.label}  ${numbers.format(stats.files)} files, ${numbers.format(responses)} responses\n`);
  }
  const tools = new Set(report.sessions.map(entry => entry.tool));
  const days = new Set<string>();
  for (const row of report.rows) {
    tools.add(row.tool);
    days.add(row.date);
  }
  process.stderr.write(`Usage  ${numbers.format(tools.size)} tools, ${numbers.format(days.size)} days\n`);
  if (options.out === undefined && !options.json) return share(report, options, tools.size, days.size);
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
