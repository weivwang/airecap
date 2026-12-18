import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { persona } from '@insights/persona';
import { Report } from '@/components/Report';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { planFrom } from '@/lib/plan';
import { reportProps } from '@/lib/report-page';
import { SITE_NAME } from '@/lib/site';
import { loadReport, standing } from '@/lib/store';
import { usd } from '@/lib/view';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) return {};
  const { insights, view } = await reportProps(report);
  const plan = planFrom((await searchParams).p) ?? (await standing(id))?.plan ?? view.defaultPlan;
  const { title } = persona(insights, plan * view.months || null);
  const heading = `${title} · ${SITE_NAME}`;
  const description =
    `${view.year} 年用了 ${view.tokens.value} ${view.tokens.unit} token` +
    (view.unit === 'usd' ? `，按 API 标价值 ${usd(view.cost)}。` : '。');
  const image = { url: `${await siteOrigin()}/r/${id}/og?p=${plan}`, ...OG_SIZE };
  return {
    title: heading,
    description,
    openGraph: { title: heading, description, images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
    // One person's numbers, reachable by link only.
    robots: { index: false },
  };
}

export default async function ReportPage({ params, searchParams }: Props) {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) notFound();
  const [props, listed] = await Promise.all([reportProps(report), standing(id)]);
  return <Report {...props} id={id} standing={listed} initialPlan={planFrom((await searchParams).p) ?? listed?.plan ?? null} />;
}
