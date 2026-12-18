import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { derive, type Insights } from '@insights/derive';
import { persona } from '@insights/persona';
import { Pk, type PkSide } from '@/components/Pk';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { compare } from '@/lib/pk';
import { planFrom } from '@/lib/plan';
import { makeQr } from '@/lib/qr';
import { SITE_NAME } from '@/lib/site';
import { loadReport, standing } from '@/lib/store';
import { buildView } from '@/lib/view';

type Props = {
  params: Promise<{ a: string; b: string }>;
  /** `p` and `q` are the two sides' monthly subscriptions, as their own links carried them. */
  searchParams: Promise<{ p?: string | string[]; q?: string | string[] }>;
};

async function side(id: string, linked: string | string[] | undefined): Promise<{ insights: Insights; side: PkSide } | null> {
  const report = await loadReport(id);
  if (!report) return null;
  const insights = derive(report);
  const view = buildView(insights);
  const listed = await standing(id);
  const plan = planFrom(linked) ?? listed?.plan ?? view.defaultPlan;
  return { insights, side: { title: persona(insights, plan * view.months || null).title, name: listed?.name ?? null } };
}

async function load({ params, searchParams }: Props) {
  const [{ a, b }, { p, q }] = [await params, await searchParams];
  if (a === b) return null;
  const [left, right] = await Promise.all([side(a, p), side(b, q)]);
  return left && right ? { left, right, ids: [a, b] as [string, string] } : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const pk = await load(props);
  if (!pk) return {};
  const { score } = compare(pk.left.insights, pk.right.insights);
  const title = `${pk.left.side.name ?? pk.left.side.title} ${score[0]} : ${score[1]} ${pk.right.side.name ?? pk.right.side.title}`;
  const heading = `${title} · ${SITE_NAME}`;
  const { p, q } = await props.searchParams;
  const query = new URLSearchParams();
  for (const [name, value] of [['p', p], ['q', q]] as const) if (typeof value === 'string') query.set(name, value);
  const image = { url: `${await siteOrigin()}/pk/${pk.ids[0]}/${pk.ids[1]}/og?${query}`, ...OG_SIZE };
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
  const { rows, score } = compare(pk.left.insights, pk.right.insights);
  return (
    <Pk
      year={pk.left.insights.year}
      a={pk.left.side}
      b={pk.right.side}
      rows={rows}
      score={score}
      qr={makeQr(await siteOrigin())}
      ids={pk.ids}
    />
  );
}
