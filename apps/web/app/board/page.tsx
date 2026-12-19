import { skyline } from '@/components/Skyline';
import type { Metadata } from 'next';
import Link from 'next/link';
import { int } from '@insights/format';
import { personaTitle } from '@insights/persona';
import { requestMessages } from '@/lib/locale';
import type { Messages } from '@/lib/messages';
import { board, BOARD_METRICS, type BoardMetric, type BoardRow } from '@/lib/store';
import { usd } from '@/lib/view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await requestMessages();
  return { title: `${t.board.title} · ${t.site}` };
}
// The board changes whenever someone joins it.
export const dynamic = 'force-dynamic';

const tabs = (t: Messages): Record<BoardMetric, { label: string; value(row: BoardRow): string }> => ({
  cost: { label: t.board.cost, value: (r) => usd(r.cost) },
  tokens: { label: t.board.tokens, value: (r) => t.count(r.tokens) },
  streak: { label: t.board.streak, value: (r) => t.days(int(r.streak)) },
  parallel: { label: t.board.parallel, value: (r) => t.items(int(r.parallel)) },
});

export default async function BoardPage({ searchParams }: { searchParams: Promise<{ by?: string | string[] }> }) {
  const asked = (await searchParams).by;
  const by = BOARD_METRICS.find((m) => m === asked) ?? 'cost';
  const rows = await board(by);
  const t = await requestMessages();
  const TABS = tabs(t);
  return (
    <main className="board">
      <header>
        <svg viewBox="0 -10 500 110" aria-hidden="true">{skyline()}</svg>
        <h1>{t.board.title}</h1>
      </header>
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
              <Link href={`/r/${r.id}`}>
                <span className="rank">{i + 1}</span>
                <span className="who">
                  <b>{r.name}</b>
                  <small>{personaTitle(r.persona, t.locale) ?? r.persona} · {r.tool}</small>
                </span>
                <strong>{TABS[by].value(r)}</strong>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="sub">{t.board.empty}</p>
      )}
      <Link className="mine" href="/">{t.footer.getMine}</Link>
    </main>
  );
}
