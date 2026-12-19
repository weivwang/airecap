import { count } from '@/lib/events';
import { deleteReport } from '@/lib/store';
import { readJson } from '@/lib/request';

type Context = { params: Promise<{ id: string }> };

/** The uploader removes their report. Anyone else, or an unknown id, gets the same 404. */
export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  const body = await readJson(request);
  const done = await deleteReport((await params).id, body?.key);
  if (done) await count([['delete', '']]);
  return done ? new Response(null, { status: 204 }) : Response.json({ error: 'not found' }, { status: 404 });
}
