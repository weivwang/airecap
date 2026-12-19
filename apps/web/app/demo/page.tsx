import type { Metadata } from 'next';
import { Report } from '@/components/Report';
import { demoReport } from '@/lib/demo';
import { reportProps } from '@/lib/report-page';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: `示例 · ${SITE_NAME}` };

export default async function DemoPage() {
  return <Report {...(await reportProps(demoReport()))} subscriptions={['claude', 'chatgpt', 'cursor', 'kimi', 'doubao']} />;
}
