'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { skyline } from './Skyline';
import { ems } from '@/lib/typeset';
import { mine } from '@/lib/mine';
import type { PkRow } from '@/lib/pk';
import { useT } from './I18n';
import { QrCode, type Qr } from './Stamp';
import { ShareActions } from './ShareActions';

export interface PkSide {
  /** Persona title, as on that person's card. */
  title: string;
  /** The name they chose for the board, when they are on it. */
  name: string | null;
}

/** Two years set against each other, as one card to save and post. */
export function Pk({
  year, a, b, rows, score, qr, ids,
}: {
  year: number;
  a: PkSide;
  b: PkSide;
  rows: PkRow[];
  score: [number, number];
  qr: Qr;
  ids: [string, string];
}) {
  const t = useT();
  const card = useRef<HTMLDivElement>(null);
  // Which side the viewer is, if either: 0, 1, or -1 for someone else. Unknown until the browser is asked.
  const [me, setMe] = useState<number | null>(null);
  useEffect(() => setMe(ids.indexOf(mine()?.id ?? '')), [ids]);
  // A side without a board name is 「我」 or 「TA」 to the two people on the card, and unnamed to anyone else.
  const label = (side: PkSide, i: number) => side.name ?? (me === null || me < 0 ? null : me === i ? t.pk.me : t.pk.them);

  return (
    <main className="report">
      <section className="comparison">
        <div className="card city pk" ref={card}>
          <svg className="sky" viewBox="0 0 500 535" aria-hidden="true">
            <g transform="translate(0 435)">{skyline()}</g>
          </svg>
          <p className="city-top"><span>{year} · {t.pk.title}</span><span>{t.pk.persona(year)}</span></p>
          <div className="versus">
            {[a, b].map((side, i) => (
              <div key={i}>
                <strong style={{ fontSize: `calc(var(--u) * ${Math.min(29, 184 / ems(side.title))})` }}>{side.title}</strong>
                <b>{label(side, i)}</b>
              </div>
            ))}
          </div>
          <div className="duels">
            {rows.map((r) => (
              <div className="duel" key={r.label}>
                <span className={r.win === 'a' ? 'win' : undefined}>{r.a}</span>
                <span>{r.label}</span>
                <span className={r.win === 'b' ? 'win' : undefined}>{r.b}</span>
              </div>
            ))}
          </div>
          <div className="ground">
            <div className="score">{score[0]}<i>:</i><span>{score[1]}</span></div>
            <div className="city-qr">
              <div><QrCode qr={qr} /></div>
              {t.pk.scan}
            </div>
          </div>
        </div>
        <ShareActions card={card} kind="pk" name={`xiaopiao-pk-${year}`} />
        {me !== null && me < 0 && <div className="after"><Link className="mine" href="/">{t.footer.getMine}</Link></div>}
      </section>
    </main>
  );
}
