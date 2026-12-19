import { CITY_GROUND, seeded } from '@/lib/city';
import { build } from './build';
import { CardFrame, Stats, type CardProps } from './CardFrame';
import { useT } from './I18n';

/** Book covers: the tool colours, plus a plain one. */
const COVERS = ['#e76624', '#338ced', '#d28e05', '#0aac23', '#9887ef', '#e24d8b', '#149fb5', '#f4f1ea'];
/** The pile is this many books at least, and grows with the real count without leaving the card. */
const MIN_PILE = 9;
const MAX_PILE = 21;
const CENTRE = 250;

/** What the models wrote, as a pile of a book everyone knows. */
export function Books(card: CardProps) {
  const t = useT();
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
      <g key={i} {...build('drop', i * 65)}>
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
      title={t.card.books.title(w.count, w.whole)}
      sky={books}
    >
      <Stats
        items={[
          [view.outputCount, t.card.books.written],
          view.readPerWrite && [t.items(view.readPerWrite), t.card.books.read],
          view.cacheHit && [view.cacheHit, t.card.books.cache],
        ]}
      />
    </CardFrame>
  );
}
