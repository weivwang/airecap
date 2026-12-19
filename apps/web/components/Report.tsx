'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { claim } from '@/lib/mine';
import { cleanSubscriptions, SUBSCRIPTIONS, subscriptionsOf } from '@/lib/subscriptions';
import { dayPart, usd, type ReportView } from '@/lib/view';
import { GetStarted, type Start } from './GetStarted';
import { DailyChart } from './DailyChart';
import { Heat } from './Heat';
import { Lights } from './Lights';
import { Books } from './Books';
import { City } from './City';
import type { Qr } from './Stamp';
import { ReportFooter, type Standing } from './ReportFooter';
import { MIN_RANKED, Rank } from './Rank';
import { ShareActions } from './ShareActions';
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
  /** How a visitor gets a receipt of their own. */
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
  const persona = useMemo(() => pickPersona(insights), [insights]);

  const r = view.rhythm;

  // The share cards, side by side in a strip the viewer swipes through; each can be saved on its own.
  const share = { view, qr, sample };
  const cards: { key: string; label: string; draw: (ref: Ref<HTMLDivElement>) => ReactNode }[] = [
    { key: 'city', label: '全年', draw: (ref) => <City ref={ref} persona={persona} {...share} /> },
    ...(view.ranking.length >= MIN_RANKED ? [{ key: 'rank', label: '最爱', draw: (ref: Ref<HTMLDivElement>) => <Rank ref={ref} {...share} /> }] : []),
    ...(r ? [{ key: 'lights', label: '作息', draw: (ref: Ref<HTMLDivElement>) => <Lights ref={ref} {...share} /> }] : []),
    ...(view.months.filter(Boolean).length >= MIN_MONTHS ? [{ key: 'street', label: '每月', draw: (ref: Ref<HTMLDivElement>) => <Street ref={ref} {...share} /> }] : []),
    ...(r && r.parallel >= MIN_CREW ? [{ key: 'site', label: '并行', draw: (ref: Ref<HTMLDivElement>) => <Site ref={ref} {...share} /> }] : []),
    ...(view.written ? [{ key: 'books', label: '产出', draw: (ref: Ref<HTMLDivElement>) => <Books ref={ref} {...share} /> }] : []),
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
    cards.push({ key: 'signs', label: '订阅', draw: (ref) => <Signs ref={ref} subscriptions={subscriptionsOf(chosen)} {...share} /> });
  }

  const strip = useRef<HTMLDivElement>(null);
  const drawn = useRef<(HTMLDivElement | null)[]>([]);
  /** The card in view: the one the buttons copy and save. */
  const card = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    card.current = drawn.current[shown] ?? null;
  }, [shown]);
  const show = (i: number) => strip.current?.scrollTo({ left: i * strip.current.clientWidth, behavior: 'smooth' });

  const tokens = `${view.tokens.value} ${view.tokens.unit}`;
  // A dollar amount carries its own sign; a bare token count needs the word.
  const tokenUnit = priced ? undefined : 'token';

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
            <div className="seg tabs">
              {cards.map((c, i) => (
                <button key={c.key} type="button" aria-pressed={i === shown} onClick={() => show(i)}>{c.label}</button>
              ))}
            </div>
          )}
          {ownerKey && cards[shown]?.key === 'signs' && (
            <div className="chips" role="group" aria-label="我订阅的 AI">
              {SUBSCRIPTIONS.map((s) => (
                <button key={s.id} type="button" aria-pressed={chosen.includes(s.id)} onClick={() => toggle(s.id)}>{s.name}</button>
              ))}
              {unsaved && <p role="alert">没保存上，再点一次</p>}
            </div>
          )}
        </div>
        <div className="side">
          <p className="label">{view.year} · {sample ? '示例' : priced ? '按 API 标价折算' : '全年用量'}</p>
          <p className="hero">
            {priced ? usd(view.cost) : <>{view.tokens.value}<small>{view.tokens.unit} token</small></>}
          </p>
          <p className="sub">{priced && `${tokens} token · `}{view.sessions} 次对话 · 活跃 {view.activeDays} 天</p>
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
          <p className="label">{priced ? '每日 API 消耗' : '每日 Token 消耗'}</p>
          <DailyChart tools={view.tools} daily={view.daily} unit={view.unit} />
          <div className="tiles">
            {view.busiestDay && <Tile label="最烧的一天" value={view.busiestDay.amount} unit={tokenUnit} note={view.busiestDay.date} />}
            {view.busiestMonth && <Tile label="最烧的一个月" value={view.busiestMonth.amount} unit={tokenUnit} note={view.busiestMonth.month} />}
            {view.perSession && <Tile label="平均每次对话" value={view.perSession} unit={tokenUnit} />}
            {view.longestBreak > 0 && <Tile label="最久没碰 AI" value={view.longestBreak} unit="天" />}
          </div>
        </div>

        {view.models.tiles.length > 0 && (
          <div>
            <p className="label">{view.models.count > 1 ? `模型 · 用过 ${view.models.count} 个` : '模型'}</p>
            <div className="tiles">
              {view.models.tiles.map((t) => (
                <Tile key={t.label} label={t.label} value={t.model} note={t.note} name />
              ))}
            </div>
            {view.models.eras.length > 0 && (
              <p className="eras">
                <span>每月最爱</span>
                {view.models.eras.map((e) => (
                  <span key={e.months}>{e.months} <b>{e.model}</b></span>
                ))}
              </p>
            )}
          </div>
        )}

        {r && (
          <div>
            <p className="label">作息</p>
            <Heat heat={r.heat} />
            <div className="tiles">
              <Tile label="最活跃" value={r.peakHour > 12 ? r.peakHour - 12 : r.peakHour} unit="点" before={dayPart(r.peakHour)} />
              {r.peakWeekday && <Tile label="每周最肝" value={r.peakWeekday} />}
              {r.lateNights > 0 && <Tile label="凌晨还在跑" value={r.lateNights} unit="夜" />}
              {view.streak > 0 && <Tile label="最长连续" value={view.streak} unit="天" />}
            </div>
          </div>
        )}

        {r && (
          <div>
            <p className="label">当老板</p>
            <div className="tiles">
              {r.parallel > 0 && <Tile label="最多同时开工" value={r.parallel} unit="个 Agent" />}
              {r.subagents && <Tile label="派出子 Agent" value={r.subagents} unit="个" />}
              <Tile label="累计使用时长" value={r.activeHours} unit="小时" />
              {r.longest && <Tile label="最长一次对话" value={r.longest} unit="小时" />}
            </div>
          </div>
        )}

        <div>
          <p className="label">AI 干的活</p>
          <div className="tiles">
            <Tile label="AI 写了" value={view.output.value} unit={`${view.output.unit} token`} note={view.books ?? undefined} />
            {view.readPerWrite && <Tile label="每写 1 个 token，先读" value={view.readPerWrite} unit="个" />}
            {view.cacheHit && <Tile label="缓存命中" value={view.cacheHit} />}
          </div>
        </div>
      </section>
    </main>
  );
}
