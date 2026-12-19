import type { Metadata } from 'next';
import { Report } from '@/components/Report';
import { demoReport } from '@/lib/demo';
import { requestMessages } from '@/lib/locale';
import { reportProps } from '@/lib/report-page';

export async function generateMetadata(): Promise<Metadata> {
  const t = await requestMessages();
  return { title: `${t.home.sampleTitle} · ${t.site}` };
}

export default async function DemoPage() {
  const props = await reportProps(demoReport(), await requestMessages());
  return <Report {...props} subscriptions={['claude', 'chatgpt', 'cursor', 'kimi', 'doubao']} />;
}
