import { readJson } from '@/lib/request';
import { setSubscriptions } from '@/lib/store';
import { cleanSubscriptions } from '@/lib/subscriptions';

type Context = { params: Promise<{ id: string }> };

/** The uploader says which AI subscriptions they pay for; an empty list clears it. */
export async function PUT(request: Request, { params }: Context): Promise<Response> {
  const body = await readJson(request);
  const chosen = cleanSubscriptions(body?.subscriptions);
  if (!chosen) return Response.json({ error: 'subscriptions' }, { status: 400 });
  return (await setSubscriptions((await params).id, body?.key, chosen))
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'not found' }, { status: 404 });
}
