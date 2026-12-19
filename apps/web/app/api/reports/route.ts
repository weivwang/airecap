import { derive } from '@insights/derive';
import { MAX_REPORT_BYTES, parseReport } from '@scanner/validate';
import { metricsOf } from '@/lib/board';
import { count } from '@/lib/events';
import { saveReport } from '@/lib/store';
import { siteOrigin } from '@/lib/origin';

const json = (body: unknown, status: number) => Response.json(body, { status });

/** Receives one report from the scanner, keeps it only if it passes the allowlist, returns its link. */
export async function POST(request: Request): Promise<Response> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_REPORT_BYTES) {
    return json({ error: 'report too large' }, 413);
  }
  const text = await request.text();
  if (text.length > MAX_REPORT_BYTES) return json({ error: 'report too large' }, 413);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'body is not JSON' }, 400);
  }
  const parsed = parseReport(body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  const { id, key } = await saveReport(parsed.report, metricsOf(derive(parsed.report)));
  await count([['upload', '']]);
  // The key rides in the fragment: it reaches the uploader's browser and is never sent back in a
  // page request, so it stays out of server logs and out of any link copied from the page.
  return json({ id, url: `${await siteOrigin()}/r/${id}#k=${key}` }, 201);
}
