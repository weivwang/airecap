import type { Ref } from 'react';
import type { Persona } from '@insights/persona';
import type { ReportView } from '@/lib/view';
import { amount, usd } from '@/lib/view';

/** A QR code as its dark modules: `size` rows of `size` characters, "1" = dark. */
export interface Qr {
  size: number;
  cells: string;
}

export function QrCode({ qr }: { qr: Qr }) {
  let d = '';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.cells[y * qr.size + x] === '1') d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" aria-hidden="true">
      <path d={d} fill="#1c1b19" />
    </svg>
  );
}

const STAMP_INK = '#c8281e';
const STAMP_FONT = '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';

/** The red stamp is drawn for four characters; a longer title shrinks to fit the same frame. */
export function Stamp({ year, title }: { year: number; title: string }) {
  const size = Math.min(41, Math.floor(172 / [...title].length) - 3);
  return (
    <svg className="stamp" viewBox="0 0 220 104" role="img" aria-label={title}>
      <defs>
        <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -6 4.5" result="m" />
          <feComposite in="SourceGraphic" in2="m" operator="in" />
        </filter>
      </defs>
      {/* Colour and font are attributes, not CSS: the image export drops CSS rules on SVG text. */}
      <g filter="url(#ink)" stroke={STAMP_INK} fontFamily={STAMP_FONT} fontWeight="900">
        <rect x="4" y="4" width="212" height="96" rx="9" fill="none" strokeWidth="6" />
        <rect x="13" y="13" width="194" height="78" rx="4" fill="none" strokeWidth="1.5" />
        <text x="110" y="35" textAnchor="middle" fontSize="13" letterSpacing="5" strokeWidth=".3" fill={STAMP_INK}>{year} 年度人格</text>
        <text x="110" y={64 + size * 0.36} textAnchor="middle" fontSize={size} letterSpacing="3" strokeWidth="1" fill={STAMP_INK}>{title}</text>
      </g>
    </svg>
  );
}

export function Row({ label, share, value, className }: { label: string; share?: string; value: string; className?: string }) {
  return (
    <div className={className ? `row ${className}` : 'row'}>
      <span>{label}</span>
      <span>{share}</span>
      <span>{value}</span>
    </div>
  );
}

/** The one thing people save and post. `plan` is the monthly subscription in USD, 0 = someone else pays. */
export function Receipt({
  view,
  plan,
  persona,
  qr,
  sample,
  ref,
}: {
  view: ReportView;
  plan: number;
  persona: Persona;
  qr: Qr;
  /** Marks made-up numbers as such, on the card itself. */
  sample?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  const paid = plan * view.months;
  const maxBar = Math.max(1, ...view.bars);
  const r = view.rhythm;
  return (
    <div className="card" ref={ref}>
      <div className="paper-shadow">
        <div className="paper">
          <h2>AI 年度小票</h2>
          <p>{sample ? `${view.year} · 示例` : view.year}</p>
          <hr />
          {view.tools.slice(0, 5).map((t) => (
            <Row key={t.name} label={t.name} share={t.share} value={amount(t.amount, view.unit)} />
          ))}
          <hr />
          {/* Tools without a list price have no dollar value to set a subscription against. */}
          {view.unit === 'usd' && (
            <>
              <Row className="total" label="API 标价" value={usd(view.cost)} />
              {plan ? (
                <>
                  <Row label={`订阅 ${view.months} 个月`} value={usd(paid)} />
                  <Row className="big" label="值回" value={`${Math.round(view.cost / paid).toLocaleString('en-US')} 倍`} />
                </>
              ) : (
                <Row label="订阅" value="公司买单" />
              )}
              <hr />
            </>
          )}
          <Row label="Token" value={`${view.tokens.value} ${view.tokens.unit}`} />
          {view.streak > 0 && <Row label="最长连续" value={`${view.streak} 天`} />}
          {r && r.lateNights > 0 && <Row label="凌晨开工" value={`${r.lateNights} 夜`} />}
          {r && r.parallel > 0 && <Row label="Agent 峰值" value={`${r.parallel} 个`} />}
          <hr />
          <div className="bars">
            {view.bars.map((v, i) => (
              <span key={i} style={{ height: `${(Math.sqrt(v / maxBar) * 100).toFixed(1)}%` }} />
            ))}
          </div>
          <hr />
          <div className="foot">
            <div>
              <Stamp year={view.year} title={persona.title} />
              <q>{persona.line}</q>
            </div>
            <div className="qr">
              <QrCode qr={qr} />
              扫码打你的小票
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
