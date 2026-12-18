// Builds the scanner and puts it at public/cli.tgz, so the site hands out its own command-line
// tool: `npx <this site>/cli.tgz`. The command a visitor copies can then only ever run the code
// this site was built from, whatever anyone has published to npm under a similar name.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(web, '../..');
const out = path.join(web, 'public');
const staging = path.join(web, '.cli-pack');

const npm = (...args) => execFileSync('npm', args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });

npm('run', 'build', '-w', 'ai-xiaopiao');
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
mkdirSync(out, { recursive: true });
npm('pack', '-w', 'ai-xiaopiao', '--pack-destination', staging);
const [tarball] = readdirSync(staging).filter((name) => name.endsWith('.tgz'));
if (!tarball) throw new Error('npm pack produced no tarball');
renameSync(path.join(staging, tarball), path.join(out, 'cli.tgz'));
rmSync(staging, { recursive: true, force: true });
