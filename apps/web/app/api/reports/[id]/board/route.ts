import { cleanName, listingOf } from '@/lib/board';
import { count } from '@/lib/events';
import { readJson } from '@/lib/request';
import { listReport, loadReport, unlistReport } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: 'not found' }, { status: 404 });

/** The uploader puts their report on the board under a name, or changes that name. */
export async function PUT(request: Request, { params }: Context): Promise<Response> {
  const { id } = await params;
  const body = await readJson(request);
  const name = cleanName(body?.name);
  if (!name) return Response.json({ error: 'name' }, { status: 400 });
  const report = await loadReport(id);
  if (!report) return notFound();
  if (!(await listReport(id, body?.key, listingOf(report, name)))) return notFound();
  await count([['board_join', '']]);
  return new Response(null, { status: 204 });
}

/** The uploader takes their report off the board; the report itself stays. */
export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  const body = await readJson(request);
  if (!(await unlistReport((await params).id, body?.key))) return notFound();
  await count([['board_leave', '']]);
  return new Response(null, { status: 204 });
}
