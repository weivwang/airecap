'use client';

import { useMemo, useRef } from 'react';
import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { usd, type ReportView } from '@/lib/view';
import { GetStarted, type Start } from './GetStarted';
import { DailyChart } from './DailyChart';
import { Heat } from './Heat';
import { City } from './City';
import type { Qr } from './Stamp';
import { ReportFooter, type Standing } from './ReportFooter';
import { ShareActions } from './ShareActions';

/** What a Chinese speaker calls that stretch of the day. */
function dayPart(hour: number): string {
  return hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 13 ? '中午' : hour < 18 ? '下午' : '晚上';
}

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
}) {
  const sample = id === undefined;
  const priced = view.unit === 'usd';
  const card = useRef<HTMLDivElement>(null);
  const persona = useMemo(() => pickPersona(insights), [insights]);

  const r = view.rhythm;

  const tokens = `${view.tokens.value} ${view.tokens.unit}`;
  // A dollar amount carries its own sign; a bare token count needs the word.
  const tokenUnit = priced ? undefined : 'token';

  return (
    <main className="sheet">
      {/* The card and what to do with it come first; everything else is detail below. */}
      <section className="top">
        <City ref={card} view={view} persona={persona} qr={qr} sample={sample} />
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
              <ShareActions card={card} name={`xiaopiao-${view.year}`} />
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
