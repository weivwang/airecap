import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { ReactElement } from 'react';

/**
 * Link-preview images. They are drawn on the server from the same numbers the page shows, in one
 * bundled font that holds common Chinese only (see scripts/subset-font.py), so everything written
 * here stays within it and a board name, which could be any character, is never drawn. They are
 * always in Chinese: the apps that fetch them do not say which language their reader speaks.
 */

import { OG_SIZE } from './og-size';

const BG = '#0d0d0f';
const TEXT = '#f2f2f2';
const MUTED = '#9c9c9c';
const PAPER = '#f4f1ea';
const STAMP = '#c8281e';
/** Two stamps and the score share one row of a comparison image. */
const PK_STAMP = 300;

let font: Promise<Buffer> | undefined;

function loadFont(): Promise<Buffer> {
  font ??= readFile(path.join(process.cwd(), 'assets/NotoSansSC-Bold-common.ttf'));
  font.catch(() => {
    font = undefined;
  });
  return font;
}

async function render(node: ReactElement): Promise<Response> {
  return new ImageResponse(node, {
    ...OG_SIZE,
    fonts: [{ name: 'Noto Sans SC', data: await loadFont(), weight: 700, style: 'normal' }],
    // A report never changes; a day is short enough for a name change on the board to show.
    headers: { 'cache-control': 'public, max-age=86400' },
  });
}

function Frame({ label, children }: { label: string; children: ReactElement | ReactElement[] }) {
  return (
    <div
      style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
        background: BG, color: TEXT, padding: '64px 72px', fontFamily: 'Noto Sans SC',
      }}
    >
      <div style={{ display: 'flex', fontSize: 30, color: MUTED, letterSpacing: 2 }}>{label}</div>
      {children}
    </div>
  );
}

/** The red persona stamp on a scrap of receipt paper, `width` pixels wide. A longer title shrinks to fit. */
function Stamp({ year, title, tilt, width = 400 }: { year: number; title: string; tilt: number; width?: number }) {
  const k = width / 400;
  const size = Math.min(84, Math.floor(340 / [...title].length)) * k;
  return (
    <div style={{ display: 'flex', background: PAPER, padding: 28 * k, borderRadius: 6, transform: `rotate(${tilt}deg)` }}>
      <div
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center', width, padding: `${18 * k}px 0 ${22 * k}px`,
          border: `${8 * k}px solid ${STAMP}`, borderRadius: 18 * k, color: STAMP,
        }}
      >
        <div style={{ display: 'flex', fontSize: 24 * k, letterSpacing: 8 * k }}>{year} 年度人格</div>
        <div style={{ display: 'flex', fontSize: size, lineHeight: 1.25, letterSpacing: 4 * k }}>{title}</div>
      </div>
    </div>
  );
}

export function reportImage(card: { year: number; hero: string; facts: string[]; title: string }): Promise<Response> {
  return render(
    <Frame label={`AI 年度小票 · ${card.year}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: card.hero.length > 8 ? 112 : 148, lineHeight: 1.05, letterSpacing: -4 }}>{card.hero}</div>
          <div style={{ display: 'flex', fontSize: 38, color: MUTED, marginTop: 22 }}>{card.facts.join(' · ')}</div>
        </div>
        <Stamp year={card.year} title={card.title} tilt={-6} />
      </div>
      <div style={{ display: 'flex' }} />
    </Frame>,
  );
}

export function pkImage(card: { year: number; a: string; b: string; score: [number, number] }): Promise<Response> {
  return render(
    <Frame label={`AI 年度 PK · ${card.year}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Stamp year={card.year} title={card.a} tilt={-5} width={PK_STAMP} />
        <div style={{ display: 'flex', fontSize: 120, letterSpacing: -2 }}>
          {card.score[0]}
          <span style={{ color: MUTED, margin: '0 18px' }}>:</span>
          {card.score[1]}
        </div>
        <Stamp year={card.year} title={card.b} tilt={5} width={PK_STAMP} />
      </div>
      <div style={{ display: 'flex' }} />
    </Frame>,
  );
}

export function siteImage(year: number): Promise<Response> {
  return render(
    <Frame label={`AI 年度小票 · ${year}`}>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 104, lineHeight: 1.2, letterSpacing: -3 }}>
        <div style={{ display: 'flex' }}>你今年用 AI 写代码</div>
        <div style={{ display: 'flex' }}>花了多少？</div>
      </div>
      <div style={{ display: 'flex' }} />
    </Frame>,
  );
}
