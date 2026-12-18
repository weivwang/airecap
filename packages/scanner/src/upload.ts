import { spawn } from 'node:child_process';
import type { UsageReport } from './schema.ts';
import { httpUrl } from './site.ts';
import { parseReport } from './validate.ts';

export class UploadError extends Error {
  constructor(readonly status: number | 'network', readonly reason: 'upload' | 'validation' = 'upload') {
    super(String(status));
  }
}

export async function uploadReport(
  report: UsageReport, site: string, fetchImpl: typeof fetch = fetch,
): Promise<{ id: string; url: string }> {
  const endpoint = httpUrl(site);
  if (!endpoint) throw new UploadError('network');
  // Validate at the transport boundary so other callers cannot send extra fields.
  const parsed = parseReport(report);
  if (!parsed.ok) throw new UploadError('network', 'validation');
  endpoint.pathname = endpoint.pathname.replace(/\/+$/, '') + '/api/reports';
  endpoint.search = '';
  endpoint.hash = '';

  let status: UploadError['status'] = 'network';
  try {
    const response = await fetchImpl(endpoint.href, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(parsed.report),
      signal: AbortSignal.timeout(30_000),
      // A 307 or 308 could otherwise replay the POST on a different origin.
      redirect: 'manual',
    });
    status = response.status;
    if (status !== 201) {
      await response.body?.cancel();
    } else {
      const data: unknown = await response.json();
      if (data && typeof data === 'object' && 'id' in data && 'url' in data &&
          typeof data.id === 'string' && typeof data.url === 'string') {
        const url = httpUrl(data.url);
        if (url?.origin === endpoint.origin) return { id: data.id, url: url.href };
      }
    }
  } catch {
    // Neither fetch errors nor response bodies are safe to print.
  }
  throw new UploadError(status);
}

export function openInBrowser(url: string, platform: NodeJS.Platform = process.platform, spawnImpl = spawn) {
  try {
    const command = platform === 'darwin' ? 'open' : platform === 'win32' ? 'cmd' : 'xdg-open';
    // Never interpolate shell metacharacters into a cmd command. Expand
    // query strings and percent-encoded paths once, within double quotes.
    const indirect = platform === 'win32' && /[&|<>^%!"()\s]/.test(url);
    const args = platform === 'win32' ? ['/c', 'start', '', url] : [url];
    const child = indirect
      ? spawnImpl('cmd', ['/d', '/v:off', '/c', 'start', '""', '"%AI_WRAPPED_OPEN_URL%"'], {
        detached: true, stdio: 'ignore', windowsVerbatimArguments: true,
        env: { ...process.env, AI_WRAPPED_OPEN_URL: new URL(url).href },
      })
      : spawnImpl(command, args, { detached: true, stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  } catch {
    // The URL has already been printed.
  }
}
