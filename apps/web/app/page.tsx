import Link from 'next/link';
import { persona } from '@insights/persona';
import { CopyCommand } from '@/components/CopyCommand';
import { Receipt } from '@/components/Receipt';
import { demoReport } from '@/lib/demo';
import { reportProps } from '@/lib/report-page';

export default async function HomePage() {
  const { insights, view, qr } = await reportProps(demoReport());
  const plan = view.defaultPlan;
  return (
    <main className="home">
      <div className="pitch">
        <h1>你今年用 AI 写代码<br />花了多少？</h1>
        <CopyCommand />
        <p className="sub">在电脑终端运行 · 只传汇总数字 · 代码开源</p>
      </div>
      <Link href="/demo" aria-label="看示例报告">
        <Receipt view={view} plan={plan} persona={persona(insights, plan * view.months)} qr={qr} sample />
      </Link>
    </main>
  );
}
