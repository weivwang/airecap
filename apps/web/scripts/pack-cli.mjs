// Builds the scanner and puts it at .cli/cli.tgz, which app/cli.tgz/route.ts serves, so the site hands out its own command-line
// tool: `npx <this site>/cli.tgz`. The command a visitor copies can then only ever run the code
// this site was built from, whatever anyone has published to npm under a similar name.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(web, '../..');
const out = path.join(web, '.cli');
const staging = path.join(web, '.cli-pack');

const npm = (...args) => execFileSync('npm', args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });

npm('run', 'build', '-w', 'xiaopiao');

// A deployed site hands out a tool that uploads to that site: SITE_URL replaces the scanner's
// built-in default (this machine, for development) in the build that goes into the tarball.
const site = process.env.SITE_URL?.replace(/\/+$/, '');
if (site) {
  if (!/^https?:\/\/[^\s'"\\]+$/.test(site)) throw new Error('SITE_URL is not an http(s) URL');
  const file = path.join(root, 'packages/scanner/dist/site.js');
  const built = readFileSync(file, 'utf8');
  const pointed = built.replace(/DEFAULT_SITE = '[^']*'/, `DEFAULT_SITE = '${site}'`);
  if (pointed === built && !built.includes(`'${site}'`)) throw new Error('could not point the scanner at SITE_URL');
  writeFileSync(file, pointed);
}
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
mkdirSync(out, { recursive: true });
npm('pack', '-w', 'xiaopiao', '--pack-destination', staging);
const [tarball] = readdirSync(staging).filter((name) => name.endsWith('.tgz'));
if (!tarball) throw new Error('npm pack produced no tarball');
renameSync(path.join(staging, tarball), path.join(out, 'cli.tgz'));
rmSync(staging, { recursive: true, force: true });
