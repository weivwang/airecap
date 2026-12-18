import type { Metadata } from 'next';
import Link from 'next/link';
import { int, zhBig } from '@insights/format';
import { SITE_NAME } from '@/lib/site';
import { board, BOARD_METRICS, type BoardMetric, type BoardRow } from '@/lib/store';
import { usd } from '@/lib/view';

export const metadata: Metadata = { title: `排行榜 · ${SITE_NAME}` };
// The board changes whenever someone joins it.
export const dynamic = 'force-dynamic';

const TABS: Record<BoardMetric, { label: string; value(row: BoardRow): string }> = {
  cost: { label: 'API 标价', value: (r) => usd(r.cost) },
  tokens: {
    label: 'Token',
    value: (r) => {
      const big = zhBig(r.tokens);
      return big.unit ? `${big.value} ${big.unit}` : big.value;
    },
  },
  streak: { label: '最长连续', value: (r) => `${int(r.streak)} 天` },
  parallel: { label: 'Agent 峰值', value: (r) => `${int(r.parallel)} 个` },
};

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ by?: string | string[] }> }) {
  const asked = (await searchParams).by;
  const by = BOARD_METRICS.find((m) => m === asked) ?? 'cost';
  const rows = await board(by);
  return (
    <main className="board">
      <h1>排行榜</h1>
      <nav className="seg">
        {BOARD_METRICS.map((m) => (
          <Link key={m} href={m === 'cost' ? '/board' : `/board?by=${m}`} aria-current={m === by ? 'page' : undefined}>
            {TABS[m].label}
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <ol>
          {rows.map((r, i) => (
            <li key={r.id}>
              <Link href={`/r/${r.id}?p=${r.plan}`}>
                <span className="rank">{i + 1}</span>
                <span className="who">
                  <b>{r.name}</b>
                  <small>{r.persona} · {r.tool}</small>
                </span>
                <strong>{TABS[by].value(r)}</strong>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="sub">还没有人上榜</p>
      )}
      <Link className="mine" href="/">打一张我的小票</Link>
    </main>
  );
}
