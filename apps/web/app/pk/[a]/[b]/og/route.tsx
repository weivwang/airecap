import { derive } from '@insights/derive';
import { persona } from '@insights/persona';
import { pkImage } from '@/lib/og';
import { compare } from '@/lib/pk';
import { planFrom } from '@/lib/plan';
import { loadReport, standing } from '@/lib/store';
import { buildView } from '@/lib/view';

async function side(id: string, linked: string | null) {
  const report = await loadReport(id);
  if (!report) return null;
  const insights = derive(report);
  const view = buildView(insights);
  const plan = planFrom(linked ?? undefined) ?? (await standing(id))?.plan ?? view.defaultPlan;
  return { insights, title: persona(insights, plan * view.months || null).title };
}

/** The link preview of a comparison: both persona stamps and the score. */
export async function GET(request: Request, { params }: { params: Promise<{ a: string; b: string }> }): Promise<Response> {
  const { a, b } = await params;
  const query = new URL(request.url).searchParams;
  const [left, right] = await Promise.all([side(a, query.get('p')), side(b, query.get('q'))]);
  if (!left || !right || a === b) return new Response(null, { status: 404 });
  return pkImage({ year: left.insights.year, a: left.title, b: right.title, score: compare(left.insights, right.insights).score });
}
