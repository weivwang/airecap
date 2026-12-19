'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { claim } from '@/lib/mine';
import { cleanSubscriptions, SUBSCRIPTIONS, subscriptionsOf } from '@/lib/subscriptions';
import { usd, type ReportView } from '@/lib/view';
import { GetStarted, type Start } from './GetStarted';
import { DailyChart } from './DailyChart';
import { Heat } from './Heat';
import { useT } from './I18n';
import { Play } from './build';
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

/** How long a card takes to build once its slide is up; after it the card rests. */
const BUILD_MS = 3600;
/** With auto-play on, how long a finished card stays up before the next. */
const READ_MS = 1800;
/** A sideways drag this long, in px, turns the slide. */
const SWIPE = 40;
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

  // The share cards, a deck the viewer pages through like slides; each can be saved on its own.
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
  /** The slide that just left, and which way the deck moved: 1 forwards, -1 back. */
  const [left, setLeft] = useState<number | null>(null);
  const [dir, setDir] = useState(1);
  /** The build the slide in view is playing; 0 once it rests. The first card builds on arrival. */
  const [run, setRun] = useState(1);
  const runs = useRef(1);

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

  const tabs = useRef<HTMLDivElement>(null);
  const drawn = useRef<(HTMLDivElement | null)[]>([]);
  /** The card in view: the one the buttons copy and save. */
  const card = useRef<HTMLDivElement | null>(null);
  /** Where the lit pill sits under the tab of the card in view. */
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    card.current = drawn.current[shown] ?? null;
    const row = tabs.current;
    if (!row) return;
    const buttons = row.querySelectorAll('button');
    const active = buttons[shown];
    if (active) setPill({ left: active.offsetLeft, width: active.offsetWidth });
    // When the tabs do not all fit they scroll: keep the one for the card in view, and the
    // tab either side of it, whole.
    const first = buttons[Math.max(0, shown - 1)];
    const last = buttons[Math.min(buttons.length - 1, shown + 1)];
    if (!first || !last) return;
    const from = shown === 0 ? 0 : first.offsetLeft;
    const to = shown === buttons.length - 1 ? row.scrollWidth : last.offsetLeft + last.offsetWidth;
    if (from < row.scrollLeft) row.scrollTo({ left: from, behavior: 'smooth' });
    else if (to > row.scrollLeft + row.clientWidth) row.scrollTo({ left: to - row.clientWidth, behavior: 'smooth' });
  }, [shown, cards.length, t.locale]);

  const count = cards.length;
  const current = useRef(0);
  /** Brings slide `i` up and starts its build. */
  const turn = useCallback((i: number) => {
    const was = current.current;
    if (i < 0 || i >= count || i === was) return;
    current.current = i;
    setDir(i > was ? 1 : -1);
    setLeft(was);
    setShown(i);
    setRun(++runs.current);
  }, [count]);

  // On a screen with room, the deck stays put while the page scrolls under it, and the scroll
  // turns the slides: the page is taller by one stretch per slide after the first.
  const track = useRef<HTMLDivElement>(null);
  const stretch = useCallback(() => {
    const el = track.current;
    // Only a pinned deck turns with the page: on a phone the top is simply as tall as what is in it.
    if (!el || count < 2 || getComputedStyle(el.firstElementChild!).position !== 'sticky') return null;
    const extra = el.offsetHeight - window.innerHeight;
    return extra > 8 ? { top: el.getBoundingClientRect().top + window.scrollY, step: extra / (count - 1) } : null;
  }, [count]);
  useEffect(() => {
    const onScroll = () => {
      const s = stretch();
      if (s) turn(Math.min(count - 1, Math.max(0, Math.round((window.scrollY - s.top) / s.step))));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [count, stretch, turn]);
  /** Turns to slide `i` from a tab, a key, a tap or a swipe, and moves the page to where that slide lives. */
  const show = useCallback((i: number) => {
    if (i < 0 || i >= count) return;
    turn(i);
    const s = stretch();
    // The deck does not move while it is pinned, so the jump itself is not seen.
    if (s) window.scrollTo({ top: s.top + i * s.step, behavior: 'instant' });
  }, [count, stretch, turn]);

  // Auto-play turns the slides by itself, each once its build has had time to be read.
  const [auto, setAuto] = useState(false);
  useEffect(() => {
    if (!auto || run) return;
    if (shown >= count - 1) return setAuto(false);
    const timer = setTimeout(() => show(shown + 1), READ_MS);
    return () => clearTimeout(timer);
  }, [auto, run, shown, count, show]);
  // A build is over when its time is up: the card then holds no animation, which is what a saved image needs.
  useEffect(() => {
    if (!run) return;
    const timer = setTimeout(() => setRun(0), BUILD_MS);
    return () => clearTimeout(timer);
  }, [run]);
  /** Finishes the build at once, for a save or copy made while the card is still arriving. */
  const settle = () => flushSync(() => setRun(0));

  // Left and right arrows turn the slides, as in any deck.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, [contenteditable]')) return;
      if (e.key === 'ArrowRight') show(shown + 1);
      else if (e.key === 'ArrowLeft') show(shown - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show, shown]);
  /** Where a finger went down on the deck. */
  const touch = useRef<{ x: number; y: number } | null>(null);

  // A dollar amount carries its own sign; a bare token count needs the word.
  const tokenUnit = priced ? undefined : t.tokenWord;
  const line = t.card.totals.line(view.lineKm);
  const power = t.card.totals.power(view.power.kwh, view.power.evKm);
  // On the subscriptions slide the uploader chooses what the card shows; the choice takes the place of the numbers.
  const picking = Boolean(ownerKey) && cards[shown]?.key === 'signs';

  return (
    <main className="sheet">
      {/* The card and what to do with it come first; everything else is detail below. */}
      <div className="track" ref={track} style={{ '--slides': count } as CSSProperties}>
      <section className="top">
        <div className="deck">
          <div
            className="strip"
            style={{ '--dir': dir } as CSSProperties}
            // A tap on the right half of the card turns to the next one, on the left half to the one before.
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              show(shown + (e.clientX - box.left > box.width / 2 ? 1 : -1));
            }}
            onTouchStart={(e) => { touch.current = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY }; }}
            onTouchEnd={(e) => {
              const from = touch.current;
              touch.current = null;
              if (!from) return;
              const dx = e.changedTouches[0]!.clientX - from.x;
              const dy = e.changedTouches[0]!.clientY - from.y;
              if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) show(shown + (dx < 0 ? 1 : -1));
            }}
          >
            {cards.map((c, i) => (
              <div
                key={c.key}
                className={i === shown ? (run ? 'on play' : 'on') : i === left ? 'was' : undefined}
                aria-hidden={i !== shown}
              >
                <Play.Provider value={i === shown ? run : 0}>{c.draw((el) => { drawn.current[i] = el; })}</Play.Provider>
              </div>
            ))}
          </div>
          {cards.length > 1 && (
            <div className="turn">
              <div className="seg tabs" ref={tabs}>
                {pill && <i style={{ width: pill.width, transform: `translateX(${pill.left}px)` }} />}
                {cards.map((c, i) => (
                  <button key={c.key} type="button" aria-pressed={i === shown} onClick={() => { setAuto(false); show(i); }}>{c.label}</button>
                ))}
              </div>
              <button
                type="button"
                className={auto ? 'auto on' : 'auto'}
                aria-label={t.card.autoplay[auto ? 1 : 0]}
                title={t.card.autoplay[auto ? 1 : 0]}
                // From the last slide, auto-play starts over.
                onClick={() => { if (!auto && shown >= count - 1) show(0); setAuto(!auto); }}
              />
            </div>
          )}
        </div>
        <div className={picking ? 'side picking' : 'side'}>
          {picking && (
            <div className="pick">
              <h2 id="pick">{t.card.signs.pick}</h2>
              <div className="chips" role="group" aria-labelledby="pick">
                {SUBSCRIPTIONS.map((s) => (
                  <button key={s.id} type="button" aria-pressed={chosen.includes(s.id)} onClick={() => toggle(s.id)}>{s.name}</button>
                ))}
                {unsaved && <p role="alert">{t.card.signs.unsaved}</p>}
              </div>
            </div>
          )}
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
              <ShareActions card={card} before={settle} kind={cards[shown]?.key ?? 'city'} name={`xiaopiao-${view.year}-${cards[shown]?.key ?? 'city'}`} />
              <ReportFooter id={id} standing={standing} />
            </>
          )}
        </div>
      </section>
      </div>

      <section className="details">
        <div>
          <h2>{priced ? t.report.dailySpend : t.report.dailyTokens}</h2>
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
            <h2>{t.report.models(view.models.count)}</h2>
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
            <h2>{t.report.hours}</h2>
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
            <h2>{t.report.boss}</h2>
            <div className="tiles">
              {r.parallel > 0 && <Tile label={t.report.parallel} value={r.parallel} unit={t.unit.agents} />}
              <Tile label={t.report.agents} value={view.agents} unit={t.unit.items} />
              {r.subagents && <Tile label={t.report.subagents} value={r.subagents} unit={t.unit.items} />}
              <Tile label={t.report.totalTime} value={r.activeHours} unit={t.unit.hours} />
              {r.longest && <Tile label={t.report.longest} value={r.longest} unit={t.unit.hours} />}
            </div>
          </div>
        )}

        <div>
          <h2>{t.report.work}</h2>
          <div className="tiles">
            <Tile label={t.report.wrote} value={view.output.value} unit={t.tokenUnit(view.output.unit)} note={view.written ? t.report.books(view.written.count, view.written.whole) : undefined} />
            {view.readPerWrite && <Tile label={t.report.read} value={view.readPerWrite} unit={t.report.pages} />}
            {view.readTime && <Tile label={t.report.readTime} value={view.readTime.split(' ')[0]!} unit={view.readTime.split(' ')[1]} />}
            {view.cacheHit && <Tile label={t.report.cache} value={view.cacheHit} />}
          </div>
        </div>

        <div>
          <h2>{t.report.convert}</h2>
          <div className="tiles">
            <Tile label={line.laps ? t.report.laps : t.report.lineLength} value={line.n} unit={line.unit} note={t.report.lineBasis} />
            <Tile label={t.report.power} value={power.n} unit={t.report.kwh} note={t.report.powerBasis} />
            <Tile label={t.report.ev} value={power.ev.n} unit={power.ev.unit} note={t.report.evBasis} />
          </div>
        </div>
      </section>
    </main>
  );
}
