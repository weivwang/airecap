import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { persona } from '@insights/persona';
import { Report } from '@/components/Report';
import { requestMessages } from '@/lib/locale';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { reportProps } from '@/lib/report-page';
import { loadReport, loadSubscriptions, standing } from '@/lib/store';
import { usd } from '@/lib/view';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) return {};
  const t = await requestMessages();
  const { insights, view } = await reportProps(report, t);
  const { title } = persona(insights, t.locale);
  const heading = `${title} · ${t.site}`;
  const description = t.report.summary(view.year, view.tokensText, view.unit === 'usd' ? usd(view.cost) : null);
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
  const [props, listed, subscriptions] = await Promise.all([
    reportProps(report, await requestMessages()),
    standing(id),
    loadSubscriptions(id),
  ]);
  return <Report {...props} id={id} standing={listed} subscriptions={subscriptions} />;
}
