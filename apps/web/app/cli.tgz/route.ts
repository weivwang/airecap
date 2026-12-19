import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { count } from '@/lib/events';

/** Where scripts/pack-cli.mjs leaves the command-line tool this site hands out. */
const FILE = path.join(process.cwd(), '.cli', 'cli.tgz');
const HEADERS = { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' };

export const dynamic = 'force-dynamic';

/** `npx <site>/cli.tgz` fetches the tool here; each fetch is one more run of the command, roughly. */
export async function GET(): Promise<Response> {
  let file: Buffer;
  try {
    file = await readFile(FILE);
  } catch {
    return new Response('the command-line tool has not been built: run `npm run pack-cli -w @xiaopiao/web`\n', { status: 503 });
  }
  await count([['cli', '']]);
  return new Response(new Uint8Array(file), { headers: { ...HEADERS, 'content-length': String(file.length) } });
}

/** Asking whether the tool is there is not a run of it. */
export async function HEAD(): Promise<Response> {
  try {
    const file = await readFile(FILE);
    return new Response(null, { headers: { ...HEADERS, 'content-length': String(file.length) } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
