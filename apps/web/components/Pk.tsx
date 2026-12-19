'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { mine } from '@/lib/mine';
import type { PkRow } from '@/lib/pk';
import { useT } from './I18n';
import { QrCode, Stamp, type Qr } from './Stamp';
import { ShareActions } from './ShareActions';

export interface PkSide {
  /** Persona title, as on that person's receipt. */
  title: string;
  /** The name they chose for the board, when they are on it. */
  name: string | null;
}

/** Two receipts set against each other, as one card to save and post. */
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
      <section className="receipt">
        <div className="card" ref={card}>
          <div className="paper-shadow">
            <div className="paper pk">
              <h2>{t.pk.title}</h2>
              <p>{year}</p>
              <hr />
              <div className="versus">
                {[a, b].map((side, i) => (
                  <div key={i}>
                    <Stamp caption={t.pk.persona(year)} title={side.title} />
                    {label(side, i) && <b>{label(side, i)}</b>}
                  </div>
                ))}
              </div>
              <hr />
              {rows.map((r) => (
                <div className="row duel" key={r.label}>
                  <span className={r.win === 'a' ? 'win' : undefined}>{r.a}</span>
                  <span>{r.label}</span>
                  <span className={r.win === 'b' ? 'win' : undefined}>{r.b}</span>
                </div>
              ))}
              <hr />
              <div className="foot">
                <p className="score">{score[0]}<i>:</i>{score[1]}</p>
                <div className="qr">
                  <QrCode qr={qr} />
                  {t.pk.scan}
                </div>
              </div>
            </div>
          </div>
        </div>
        <ShareActions card={card} name={`xiaopiao-pk-${year}`} />
        {me !== null && me < 0 && <div className="after"><Link className="mine" href="/">{t.footer.getMine}</Link></div>}
      </section>
    </main>
  );
}
