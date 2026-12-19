import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { derive, type Insights } from '@insights/derive';
import { persona } from '@insights/persona';
import { Pk, type PkSide } from '@/components/Pk';
import { requestMessages } from '@/lib/locale';
import type { Locale } from '@/lib/messages';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { compare } from '@/lib/pk';
import { makeQr } from '@/lib/qr';
import { scanned } from '@/lib/site';
import { loadReport, standing } from '@/lib/store';

type Props = { params: Promise<{ a: string; b: string }> };

async function side(id: string, locale: Locale): Promise<{ insights: Insights; side: PkSide } | null> {
  const report = await loadReport(id);
  if (!report) return null;
  const insights = derive(report);
  const listed = await standing(id);
  return { insights, side: { title: persona(insights, locale).title, name: listed?.name ?? null } };
}

async function load({ params }: Props) {
  const { a, b } = await params;
  if (a === b) return null;
  const t = await requestMessages();
  const [left, right] = await Promise.all([side(a, t.locale), side(b, t.locale)]);
  return left && right ? { left, right, ids: [a, b] as [string, string], t } : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const pk = await load(props);
  if (!pk) return {};
  const { score } = compare(pk.left.insights, pk.right.insights);
  const title = `${pk.left.side.name ?? pk.left.side.title} ${score[0]} : ${score[1]} ${pk.right.side.name ?? pk.right.side.title}`;
  const heading = `${title} · ${pk.t.site}`;
  const image = { url: `${await siteOrigin()}/pk/${pk.ids[0]}/${pk.ids[1]}/og`, ...OG_SIZE };
  return {
    title: heading,
    openGraph: { title: heading, images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
    robots: { index: false },
  };
}

export default async function PkPage(props: Props) {
  const pk = await load(props);
  if (!pk) notFound();
  const { rows, score } = compare(pk.left.insights, pk.right.insights, pk.t);
  return (
    <Pk
      year={pk.left.insights.year}
      a={pk.left.side}
      b={pk.right.side}
      rows={rows}
      score={score}
      qr={makeQr(scanned(await siteOrigin()))}
      ids={pk.ids}
    />
  );
}
