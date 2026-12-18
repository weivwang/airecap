import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { persona } from '@insights/persona';
import { Report } from '@/components/Report';
import { planFrom } from '@/lib/plan';
import { reportProps } from '@/lib/report-page';
import { SITE_NAME } from '@/lib/site';
import { loadReport } from '@/lib/store';
import { usd } from '@/lib/view';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const report = await loadReport((await params).id);
  if (!report) return {};
  const { insights, view } = await reportProps(report);
  const plan = planFrom((await searchParams).p) ?? view.defaultPlan;
  const { title } = persona(insights, plan * view.months || null);
  return {
    title: `${title} · ${SITE_NAME}`,
    description: `${view.year} 年用了 ${view.tokens.value} ${view.tokens.unit} token，按 API 标价值 ${usd(view.cost)}。`,
    // One person's numbers, reachable by link only.
    robots: { index: false },
  };
}

export default async function ReportPage({ params, searchParams }: Props) {
  const report = await loadReport((await params).id);
  if (!report) notFound();
  const props = await reportProps(report);
  return <Report {...props} initialPlan={planFrom((await searchParams).p)} />;
}
