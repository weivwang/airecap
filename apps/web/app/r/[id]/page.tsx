import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { persona } from '@insights/persona';
import { Report } from '@/components/Report';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { reportProps } from '@/lib/report-page';
import { SITE_NAME } from '@/lib/site';
import { loadReport, loadSubscriptions, standing } from '@/lib/store';
import { usd } from '@/lib/view';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) return {};
  const { insights, view } = await reportProps(report);
  const { title } = persona(insights);
  const heading = `${title} · ${SITE_NAME}`;
  const description =
    `${view.year} 年用了 ${view.tokens.value} ${view.tokens.unit} token` +
    (view.unit === 'usd' ? `，按 API 标价值 ${usd(view.cost)}。` : '。');
  const image = { url: `${await siteOrigin()}/r/${id}/og`, ...OG_SIZE };
  return {
    title: heading,
    description,
    openGraph: { title: heading, description, images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
    // One person's numbers, reachable by link only.
    robots: { index: false },
  };
}

export default async function ReportPage({ params }: Props) {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) notFound();
  const [props, listed, subscriptions] = await Promise.all([reportProps(report), standing(id), loadSubscriptions(id)]);
  return <Report {...props} id={id} standing={listed} subscriptions={subscriptions} />;
}
