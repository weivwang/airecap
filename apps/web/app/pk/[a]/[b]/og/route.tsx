import { derive } from '@insights/derive';
import { persona } from '@insights/persona';
import { pkImage } from '@/lib/og';
import { compare } from '@/lib/pk';
import { loadReport } from '@/lib/store';

async function side(id: string) {
  const report = await loadReport(id);
  if (!report) return null;
  const insights = derive(report);
  return { insights, title: persona(insights).title };
}

/** The link preview of a comparison: both persona stamps and the score. */
export async function GET(_request: Request, { params }: { params: Promise<{ a: string; b: string }> }): Promise<Response> {
  const { a, b } = await params;
  const [left, right] = await Promise.all([side(a), side(b)]);
  if (!left || !right || a === b) return new Response(null, { status: 404 });
  return pkImage({ year: left.insights.year, a: left.title, b: right.title, score: compare(left.insights, right.insights).score });
}
