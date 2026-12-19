import { cleanEvents, count } from '@/lib/events';

/** The most a page sends: a few short names. */
const MAX_BODY = 400;

/** A page says something happened; it is counted if it is on the list of things pages may count. */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return new Response(null, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const events = cleanEvents(body);
  if (!events) return new Response(null, { status: 400 });
  await count(events);
  return new Response(null, { status: 204 });
}
