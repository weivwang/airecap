'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { PLANS } from '@/lib/plan';
import { usd, type ReportView } from '@/lib/view';
import { GetStarted, type Start } from './GetStarted';
import { DailyChart } from './DailyChart';
import { Heat } from './Heat';
import { PlanPicker } from './PlanPicker';
import { Receipt, type Qr } from './Receipt';
import { ReportFooter, type Standing } from './ReportFooter';
import { ShareActions } from './ShareActions';

/** What a Chinese speaker calls that stretch of the day. */
function dayPart(hour: number): string {
  return hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 13 ? '中午' : hour < 18 ? '下午' : '晚上';
}

function Tile({ label, value, unit, before }: { label: string; value: string | number; unit?: string; before?: string }) {
  return (
    <div className="tile">
      <p>{label}</p>
      <strong>
        {before && <small className="before">{before}</small>}
        {value}
        {unit && <small>{unit}</small>}
      </strong>
    </div>
  );
}

export function Report({
  view,
  insights,
  qr,
  start,
  initialPlan,
  id,
  standing = null,
}: {
  view: ReportView;
  insights: Insights;
  qr: Qr;
  /** How a visitor gets a receipt of their own. */
  start: Start;
  /** The subscription the link carries, when it carries one. */
  initialPlan: number | null;
  /** The stored report's id. Without one the numbers are made up: nothing to share, so the page ends with how to get your own. */
  id?: string;
  /** Where the report stands on the board, when its owner listed it. */
  standing?: Standing | null;
}) {
  const sample = id === undefined;
  const priced = view.unit === 'usd';
  const [plan, setPlan] = useState(initialPlan ?? view.defaultPlan);
  const card = useRef<HTMLDivElement>(null);
  const paid = plan * view.months;
  const persona = useMemo(() => pickPersona(insights, paid || null), [insights, paid]);

  // The link carries the choice, so whoever opens it sees the same receipt.
  useEffect(() => {
    if (sample) return;
    const url = new URL(window.location.href);
    url.searchParams.set('p', String(plan));
    window.history.replaceState(null, '', url);
  }, [plan, sample]);

  const picker = <PlanPicker plans={PLANS} plan={plan} onChange={setPlan} />;
  const r = view.rhythm;
  const top = view.tools[0];

  return (
    <main className="report">
      <section>
        <p className="label">{view.year} · {sample ? '示例' : '你和 AI'}</p>
        <p className="hero">{view.tokens.value}<small>{view.tokens.unit} token</small></p>
        <p className="sub">{view.sessions} 次对话 · 活跃 {view.activeDays} 天</p>
      </section>

      {priced && <section>
        <p className="label">按 API 标价，这些值</p>
        <p className="hero">{usd(view.cost)}</p>
        <div className="paid">
          <span className="label">每月订阅</span>
          {picker}
        </div>
        <p className="back">
          {plan ? (
            <><small>{view.months} 个月值回</small>{Math.round(view.cost / paid).toLocaleString('en-US')} 倍</>
          ) : (
            <><small>公司买单</small>白用</>
          )}
        </p>
      </section>}

      <section>
        <p className="label">{priced ? '每日 API 消耗' : '每日 Token 消耗'}</p>
        <DailyChart tools={view.tools} daily={view.daily} unit={view.unit} />
      </section>

      {top && (
        <section>
          <p className="label">主力工具</p>
          <p className="hero">{top.name}<small>{top.share}</small></p>
          <div className="share-bar">
            {view.tools.map((t) => (
              <span key={t.name} style={{ flex: Math.max(t.ratio, 0.004), background: t.color }} title={`${t.name} ${t.share}（${priced ? '按 API 标价' : '按 token'}）`} />
            ))}
          </div>
          <div className="legend">
            {view.tools.map((t) => (
              <span key={t.name}><i style={{ background: t.color }} />{t.name}<b>{t.share}</b></span>
            ))}
          </div>
        </section>
      )}

      {r && (
        <section>
          <p className="label">作息</p>
          <Heat heat={r.heat} />
          <div className="tiles">
            <Tile label="最活跃" value={r.peakHour > 12 ? r.peakHour - 12 : r.peakHour} unit="点" before={dayPart(r.peakHour)} />
            {r.lateNights > 0 && <Tile label="凌晨还在跑" value={r.lateNights} unit="夜" />}
            {view.streak > 0 && <Tile label="最长连续" value={view.streak} unit="天" />}
          </div>
        </section>
      )}

      {r && (
        <section>
          <p className="label">当老板</p>
          <div className="tiles">
            {r.parallel > 0 && <Tile label="最多同时开工" value={r.parallel} unit="个 Agent" />}
            {r.subagents && <Tile label="派出子 Agent" value={r.subagents} unit="个" />}
            <Tile label="累计使用时长" value={r.activeHours} unit="小时" />
            {r.longest && <Tile label="最长一次对话" value={r.longest} unit="小时" />}
          </div>
        </section>
      )}

      <section className="receipt">
        <Receipt ref={card} view={view} plan={plan} persona={persona} qr={qr} sample={sample} />
        {priced && picker}
        {id === undefined ? (
          <GetStarted start={start} />
        ) : (
          <>
            <ShareActions card={card} name={`ai-${view.year}`} />
            <ReportFooter id={id} plan={plan} standing={standing} />
          </>
        )}
      </section>
    </main>
  );
}
