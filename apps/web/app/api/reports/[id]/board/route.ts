import { cleanName, listingOf } from '@/lib/board';
import { planFrom } from '@/lib/plan';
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
  const plan = planFrom(typeof body?.plan === 'number' ? String(body.plan) : undefined) ?? 0;
  const report = await loadReport(id);
  if (!report) return notFound();
  return (await listReport(id, body?.key, listingOf(report, name, plan))) ? new Response(null, { status: 204 }) : notFound();
}

/** The uploader takes their report off the board; the report itself stays. */
export async function DELETE(request: Request, { params }: Context): Promise<Response> {
  const body = await readJson(request);
  return (await unlistReport((await params).id, body?.key)) ? new Response(null, { status: 204 }) : notFound();
}
