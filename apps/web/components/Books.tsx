import { CITY_GROUND, seeded } from '@/lib/city';
import { CardFrame, Stats, type CardProps } from './CardFrame';

/** Book covers: the tool colours, plus a plain one. */
const COVERS = ['#e76624', '#338ced', '#d28e05', '#0aac23', '#9887ef', '#e24d8b', '#149fb5', '#f4f1ea'];
/** The pile is this many books at least, and grows with the real count without leaving the card. */
const MIN_PILE = 9;
const MAX_PILE = 21;
const CENTRE = 250;
/** A title longer than this many characters is set smaller so it stays on one line. */
const LONG_TITLE = 9;

/** What the models wrote, as a pile of a book everyone knows. */
export function Books(card: CardProps) {
  const { view } = card;
  const w = view.written;
  if (!w) return null;
  const count = Number(w.count.replace(/,/g, ''));
  const pile = Math.min(MAX_PILE, MIN_PILE + Math.round(Math.log10(count + 1) * 5));
  const random = seeded(count * 17 + pile);
  const books = [];
  let y = CITY_GROUND;
  for (let i = 0; i < pile; i++) {
    const height = 10 + Math.round(random() * 5);
    const width = 84 + Math.round(random() * 62);
    const x = CENTRE - width / 2 + Math.round((random() - 0.5) * 30);
    const cover = COVERS[Math.floor(random() * COVERS.length)]!;
    y -= height + 1;
    books.push(
      <g key={i}>
        <rect x={x} y={y} width={width} height={height} rx={2} fill={cover} />
        {/* The page block shows at one end; a band crosses the spine near the other. */}
        <rect x={x + width - 7} y={y + 2} width={5} height={height - 4} fill="#fff" opacity={0.75} />
        <rect x={x + 12} y={y} width={3} height={height} fill="#000" opacity={0.22} />
      </g>,
    );
  }
  return (
    <CardFrame
      {...card}
      title={
        <>
          AI 今年写了<br />约 {w.count} {w.unit}<br />
          <span className={w.book.length > LONG_TITLE ? 'book fit' : 'book'}>{w.book}</span>
        </>
      }
      sky={books}
    >
      <Stats
        items={[
          [`${view.output.value} ${view.output.unit}`, 'AI 写的 token'],
          view.readPerWrite && [`${view.readPerWrite} 个`, '写 1 个前先读'],
          view.cacheHit && [view.cacheHit, '缓存命中率'],
        ]}
      />
    </CardFrame>
  );
}
