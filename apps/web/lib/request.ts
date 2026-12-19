/** Largest body the small owner endpoints read: a key and a name, or a key and a short list of ids. */
const MAX_BODY = 2_000;

/** A request's JSON object, or null when it is missing, oversized or not an object. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return null;
    const body: unknown = JSON.parse(text);
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
