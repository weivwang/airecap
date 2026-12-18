import { MAX_REPORT_BYTES, parseReport } from '@scanner/validate';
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

  const id = await saveReport(parsed.report);
  return json({ id, url: `${await siteOrigin()}/r/${id}` }, 201);
}
