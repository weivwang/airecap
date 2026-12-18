import { derive } from '@insights/derive';
import { persona } from '@insights/persona';
import { reportImage } from '@/lib/og';
import { planFrom } from '@/lib/plan';
import { loadReport, standing } from '@/lib/store';
import { buildView, usd } from '@/lib/view';

/** The link preview of one report: its headline number, two facts and the persona stamp. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) return new Response(null, { status: 404 });
  const insights = derive(report);
  const view = buildView(insights);
  const plan = planFrom(new URL(request.url).searchParams.get('p') ?? undefined) ?? (await standing(id))?.plan ?? view.defaultPlan;
  const paid = plan * view.months;
  const tokens = `${view.tokens.value} ${view.tokens.unit} token`;
  const priced = view.unit === 'usd';
  return reportImage({
    year: view.year,
    hero: priced ? usd(view.cost) : `${view.tokens.value} ${view.tokens.unit}`,
    facts: priced
      ? [tokens, paid ? `值回 ${Math.round(view.cost / paid).toLocaleString('en-US')} 倍` : '公司买单']
      : ['token', `活跃 ${view.activeDays} 天`],
    title: persona(insights, paid || null).title,
  });
}
