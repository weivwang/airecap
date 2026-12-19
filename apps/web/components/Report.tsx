'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { claim } from '@/lib/mine';
import { cleanSubscriptions, SUBSCRIPTIONS, subscriptionsOf } from '@/lib/subscriptions';
import { usd, type ReportView } from '@/lib/view';
import { GetStarted, type Start } from './GetStarted';
import { DailyChart } from './DailyChart';
import { Heat } from './Heat';
import { useT } from './I18n';
import { Lights } from './Lights';
import { Books } from './Books';
import { City } from './City';
import type { Qr } from './Stamp';
import { ReportFooter, type Standing } from './ReportFooter';
import { PersonaCard } from './PersonaCard';
import { MIN_RANKED, Rank } from './Rank';
import { ShareActions } from './ShareActions';
import { Totals } from './Totals';
import { Signs } from './Signs';
import { MIN_CREW, Site } from './Site';
import { MIN_MONTHS, Street } from './Street';

/** How long the page keeps saying that a change was not saved. */
const FEEDBACK_MS = 1800;

function Tile({
  label,
  value,
  unit,
  before,
  note,
  name,
}: {
  label: string;
  value: string | number;
  unit?: string;
  before?: string;
  /** A second, smaller line: the date a record fell on, the number behind a name. */
  note?: string;
  /** The value is a name, not a number. */
  name?: boolean;
}) {
  return (
    <div className={name ? 'tile name' : 'tile'}>
      <p>{label}</p>
      <strong>
        {before && <small className="before">{before}</small>}
        {value}
        {unit && <small>{unit}</small>}
      </strong>
      {note && <em>{note}</em>}
    </div>
  );
}

export function Report({
  view,
  insights,
  qr,
  start,
  id,
  standing = null,
  subscriptions = [],
}: {
  view: ReportView;
  insights: Insights;
  qr: Qr;
  /** How a visitor gets a report of their own. */
  start: Start;
  /** The stored report's id. Without one the numbers are made up: nothing to share, so the page ends with how to get your own. */
  id?: string;
  /** Where the report stands on the board, when its owner listed it. */
  standing?: Standing | null;
  /** The AI subscriptions the uploader ticked. */
  subscriptions?: string[];
}) {
  const sample = id === undefined;
  const priced = view.unit === 'usd';
  const t = useT();
  const persona = useMemo(() => pickPersona(insights, t.locale), [insights, t.locale]);

  const r = view.rhythm;

  // The share cards, side by side in a strip the viewer swipes through; each can be saved on its own.
  const share = { view, qr, sample };
  const cards: { key: string; label: string; draw: (ref: Ref<HTMLDivElement>) => ReactNode }[] = [
    { key: 'city', label: t.card.tabs.city, draw: (ref) => <City ref={ref} persona={persona} {...share} /> },
    { key: 'totals', label: t.card.tabs.totals, draw: (ref) => <Totals ref={ref} {...share} /> },
    ...(view.ranking.length >= MIN_RANKED ? [{ key: 'rank', label: t.card.tabs.rank, draw: (ref: Ref<HTMLDivElement>) => <Rank ref={ref} {...share} /> }] : []),
    ...(r ? [{ key: 'lights', label: t.card.tabs.lights, draw: (ref: Ref<HTMLDivElement>) => <Lights ref={ref} {...share} /> }] : []),
    ...(view.months.filter(Boolean).length >= MIN_MONTHS ? [{ key: 'street', label: t.card.tabs.street, draw: (ref: Ref<HTMLDivElement>) => <Street ref={ref} {...share} /> }] : []),
    ...(r && r.parallel >= MIN_CREW ? [{ key: 'site', label: t.card.tabs.site, draw: (ref: Ref<HTMLDivElement>) => <Site ref={ref} {...share} /> }] : []),
    ...(view.written ? [{ key: 'books', label: t.card.tabs.books, draw: (ref: Ref<HTMLDivElement>) => <Books ref={ref} {...share} /> }] : []),
  ];
  const [shown, setShown] = useState(0);

  // The uploader ticks their subscriptions under the card and watches the signs light up.
  const [ownerKey, setOwnerKey] = useState<string | null>(null);
  useEffect(() => setOwnerKey(id === undefined ? null : claim(id)), [id]);
  const [chosen, setChosen] = useState(subscriptions);
  const saved = useRef(subscriptions);
  const saving = useRef(Promise.resolve());
  const [unsaved, setUnsaved] = useState(false);
  const toggle = (subscription: string) => {
    const next = cleanSubscriptions(chosen.includes(subscription) ? chosen.filter((s) => s !== subscription) : [...chosen, subscription]) ?? [];
    setChosen(next);
    // One request at a time, so the last click is what the server ends up with.
    saving.current = saving.current.then(async () => {
      const response = await fetch(`/api/reports/${id}/subscriptions`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: ownerKey, subscriptions: next }),
      }).catch(() => null);
      if (response?.ok) {
        saved.current = next;
        return;
      }
      setChosen(saved.current);
      setUnsaved(true);
      setTimeout(() => setUnsaved(false), FEEDBACK_MS);
    });
  };
  if (chosen.length || ownerKey) {
    cards.push({ key: 'signs', label: t.card.tabs.signs, draw: (ref) => <Signs ref={ref} subscriptions={subscriptionsOf(chosen)} {...share} /> });
  }
  // The deck ends on the verdict. Two of its four letters come from the timing.
  if (r) cards.push({ key: 'persona', label: t.card.tabs.persona, draw: (ref) => <PersonaCard ref={ref} persona={persona} {...share} /> });

  const strip = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const drawn = useRef<(HTMLDivElement | null)[]>([]);
  /** The card in view: the one the buttons copy and save. */
  const card = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    card.current = drawn.current[shown] ?? null;
    // When the tabs do not all fit they scroll: keep the one for the card in view, and the
    // tab either side of it, whole.
    const row = tabs.current;
    if (!row) return;
    const first = row.children[Math.max(0, shown - 1)] as HTMLElement | undefined;
    const last = row.children[Math.min(row.children.length - 1, shown + 1)] as HTMLElement | undefined;
    if (!first || !last) return;
    const from = shown === 0 ? 0 : first.offsetLeft;
    const to = shown === row.children.length - 1 ? row.scrollWidth : last.offsetLeft + last.offsetWidth;
    if (from < row.scrollLeft) row.scrollTo({ left: from, behavior: 'smooth' });
    else if (to > row.scrollLeft + row.clientWidth) row.scrollTo({ left: to - row.clientWidth, behavior: 'smooth' });
  }, [shown]);
  const show = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' });

  // A dollar amount carries its own sign; a bare token count needs the word.
  const tokenUnit = priced ? undefined : t.tokenWord;

  return (
    <main className="sheet">
      {/* The card and what to do with it come first; everything else is detail below. */}
      <section className="top">
        <div className="deck">
          <div
            className="strip"
            ref={strip}
            onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          >
            {cards.map((c, i) => (
              <div key={c.key}>{c.draw((el) => { drawn.current[i] = el; })}</div>
            ))}
          </div>
          {cards.length > 1 && (
            <div className="seg tabs" ref={tabs}>
              {cards.map((c, i) => (
                <button key={c.key} type="button" aria-pressed={i === shown} onClick={() => show(i)}>{c.label}</button>
              ))}
            </div>
          )}
          {ownerKey && cards[shown]?.key === 'signs' && (
            <div className="chips" role="group" aria-label={t.card.signs.pick}>
              {SUBSCRIPTIONS.map((s) => (
                <button key={s.id} type="button" aria-pressed={chosen.includes(s.id)} onClick={() => toggle(s.id)}>{s.name}</button>
              ))}
              {unsaved && <p role="alert">{t.card.signs.unsaved}</p>}
            </div>
          )}
        </div>
        <div className="side">
          <p className="label">{view.year} · {sample ? t.report.sample : priced ? t.report.priced : t.report.unpriced}</p>
          <p className="hero">
            {priced ? usd(view.cost) : <>{view.tokens.value}<small>{t.tokenUnit(view.tokens.unit)}</small></>}
          </p>
          <dl className="totals">
            {priced && <div><dt>{view.tokensCount}</dt><dd>{t.tokenWord}</dd></div>}
            <div><dt>{view.sessions}</dt><dd>{t.report.sessions}</dd></div>
            <div><dt>{view.activeDays}</dt><dd>{t.report.activeDays}</dd></div>
          </dl>
          {id === undefined ? (
            <GetStarted start={start} />
          ) : (
            <>
              <ShareActions card={card} name={`xiaopiao-${view.year}-${cards[shown]?.key ?? 'city'}`} />
              <ReportFooter id={id} standing={standing} />
            </>
          )}
        </div>
      </section>

      <section className="details">
        <div>
          <p className="label">{priced ? t.report.dailySpend : t.report.dailyTokens}</p>
          <DailyChart tools={view.tools} daily={view.daily} unit={view.unit} />
          <div className="tiles">
            {view.busiestDay && <Tile label={t.report.busiestDay} value={view.busiestDay.amount} unit={tokenUnit} note={view.busiestDay.date} />}
            {view.busiestMonth && <Tile label={t.report.busiestMonth} value={view.busiestMonth.amount} unit={tokenUnit} note={view.busiestMonth.month} />}
            {view.perSession && <Tile label={t.report.perSession} value={view.perSession} unit={tokenUnit} />}
            {view.longestBreak > 0 && <Tile label={t.report.longestBreak} value={view.longestBreak} unit={t.unit.days} />}
          </div>
        </div>

        {view.models.tiles.length > 0 && (
          <div>
            <p className="label">{t.report.models(view.models.count)}</p>
            <div className="tiles">
              {view.models.tiles.map((tile) => (
                <Tile key={tile.label} label={tile.label} value={tile.model} note={tile.note} name />
              ))}
            </div>
            {view.models.eras.length > 0 && (
              <p className="eras">
                <span>{t.report.byMonth}</span>
                {view.models.eras.map((e) => (
                  <span key={e.months}>{e.months} <b>{e.model}</b></span>
                ))}
              </p>
            )}
          </div>
        )}

        {r && (
          <div>
            <p className="label">{t.report.hours}</p>
            <Heat heat={r.heat} />
            <div className="tiles">
              <Tile label={t.report.peakHour} {...t.hourParts(r.peakHour)} />
              {r.peakWeekday && <Tile label={t.report.busiestWeekday} value={r.peakWeekday} />}
              {r.lateNights > 0 && <Tile label={t.report.lateNights} value={r.lateNights} unit={t.unit.nights} />}
              {view.streak > 0 && <Tile label={t.report.streak} value={view.streak} unit={t.unit.days} />}
            </div>
          </div>
        )}

        {r && (
          <div>
            <p className="label">{t.report.boss}</p>
            <div className="tiles">
              {r.parallel > 0 && <Tile label={t.report.parallel} value={r.parallel} unit={t.unit.agents} />}
              {r.subagents && <Tile label={t.report.subagents} value={r.subagents} unit={t.unit.items} />}
              <Tile label={t.report.totalTime} value={r.activeHours} unit={t.unit.hours} />
              {r.longest && <Tile label={t.report.longest} value={r.longest} unit={t.unit.hours} />}
            </div>
          </div>
        )}

        <div>
          <p className="label">{t.report.work}</p>
          <div className="tiles">
            <Tile label={t.report.wrote} value={view.output.value} unit={t.tokenUnit(view.output.unit)} note={view.written ? t.report.books(view.written.count, view.written.whole) : undefined} />
            {view.readPerWrite && <Tile label={t.report.read} value={view.readPerWrite} unit={t.unit.items} />}
            {view.cacheHit && <Tile label={t.report.cache} value={view.cacheHit} />}
          </div>
        </div>
      </section>
    </main>
  );
}
