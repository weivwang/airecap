import { createHash, timingSafeEqual } from 'node:crypto';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { counts, lastDays, type Count } from '@/lib/events';
import { totals } from '@/lib/store';

export const metadata: Metadata = { title: '统计', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

/** Days shown, today first. */
const DAYS = 14;
/** Rows in each of the lists under the table. */
const TOP = 10;

const CARD_NAMES: Record<string, string> = {
  city: '全年', totals: '用量', rank: '最爱', lights: '作息', street: '每月', site: '并行', books: '产出', signs: '订阅', persona: '人格', pk: 'PK',
};
const SOURCE_NAMES: Record<string, string> = { qr: '扫卡片上的二维码', direct: '直接打开', other: '其他' };

const hash = (text: string) => createHash('sha256').update(text).digest();

/** The table's columns: what each is called and which counts add up to it. */
const COLUMNS: { label: string; of: (c: Count) => boolean }[] = [
  { label: '日访客', of: (c) => c.name === 'visitor' },
  { label: '复制命令', of: (c) => c.name === 'copy_command' && c.dim !== 'site' },
  { label: '下载命令', of: (c) => c.name === 'cli' },
  { label: '上传报告', of: (c) => c.name === 'upload' },
  { label: '他人查看报告', of: (c) => c.name === 'view' && c.dim === 'report_visitor' },
  { label: '分享', of: (c) => c.name === 'share' },
  { label: '上榜', of: (c) => c.name === 'board_join' },
];

const sum = (rows: Count[]) => rows.reduce((total, c) => total + c.n, 0);
const int = (n: number) => n.toLocaleString('en-US');

/** The largest `TOP` groups of `rows`, by what `key` makes of each. */
function top(rows: Count[], key: (c: Count) => string): [string, number][] {
  const groups = new Map<string, number>();
  for (const c of rows) groups.set(key(c), (groups.get(key(c)) ?? 0) + c.n);
  return [...groups].sort((a, b) => b[1] - a[1]).slice(0, TOP);
}

function List({ title, rows }: { title: string; rows: [string, number][] }) {
  if (!rows.length) return null;
  return (
    <section>
      <h2>{title}</h2>
      <dl>
        {rows.map(([name, n]) => (
          <div key={name}><dt>{name}</dt><dd>{int(n)}</dd></div>
        ))}
      </dl>
    </section>
  );
}

/** The site's own counts, for whoever runs it: the address carries the key from STATS_KEY. */
export default async function StatsPage({ params }: { params: Promise<{ key: string }> }) {
  const expected = process.env.STATS_KEY;
  if (!expected || !timingSafeEqual(hash((await params).key), hash(expected))) notFound();

  const [all, held] = await Promise.all([counts(DAYS), totals()]);
  const days = lastDays(DAYS);
  const of = (name: string) => all.filter((c) => c.name === name);
  return (
    <main className="stats-page">
      <h1>统计</h1>
      <div className="tiles">
        <div className="tile"><p>报告总数</p><strong>{int(held.reports)}</strong></div>
        <div className="tile"><p>排行榜人数</p><strong>{int(held.listed)}</strong></div>
        <div className="tile"><p>近 {DAYS} 天访问人次</p><strong>{int(sum(of('visitor')))}</strong></div>
        <div className="tile"><p>近 {DAYS} 天上传</p><strong>{int(sum(of('upload')))}</strong></div>
      </div>
      <table>
        <thead>
          <tr><th>日期</th>{COLUMNS.map((c) => <th key={c.label}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day}>
              <td>{day.slice(5)}</td>
              {COLUMNS.map((c) => {
                const n = sum(all.filter((row) => row.day === day && c.of(row)));
                return <td key={c.label} className={n ? undefined : 'none'}>{int(n)}</td>;
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td>合计</td>{COLUMNS.map((c) => <td key={c.label}>{int(sum(all.filter(c.of)))}</td>)}</tr>
        </tfoot>
      </table>
      <div className="lists">
        <List title="访客从哪来" rows={top(of('source'), (c) => SOURCE_NAMES[c.dim] ?? c.dim)} />
        <List title="分享最多的卡片" rows={top(of('share'), (c) => CARD_NAMES[c.dim.split(':')[1] ?? ''] ?? c.dim)} />
        <List
          title="语言与设备"
          rows={top(of('visitor'), (c) => `${c.dim.startsWith('zh') ? '中文' : '英文'} · ${c.dim.endsWith('phone') ? '手机' : '电脑'}`)}
        />
      </div>
    </main>
  );
}
