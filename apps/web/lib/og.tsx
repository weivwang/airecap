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

import { skyline } from '../components/Skyline';
import { OG_SIZE } from './og-size';

const GOLD = '#ffcd81';
const BLUE = '#91d7ff';
const MUTED = '#c9c7df';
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

function Frame({ label, children }: { label: string; children: ReactElement }) {
  return (
    <div style={{
      width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
      backgroundImage: 'linear-gradient(180deg, #070a1c, #191743 65%, #533376)',
      color: '#f4f1ea', padding: '48px 72px', fontFamily: 'Noto Sans SC',
    }}>
      <svg width="1200" height="630" viewBox="0 0 500 262.5" style={{ position: 'absolute', left: 0, top: 0 }}>
        <path fill="#fff" opacity=".65" d="M170 19h1v1h-1zM380 51h1v1h-1zM209 147h1v1h-1zM335 31h2v2h-2zM465 95h1v1h-1zM49 147h1v1h-1zM233 39h1v1h-1z" />
        <g transform="translate(0 187.5) scale(1 .75)">{skyline()}</g>
      </svg>
      <div style={{ display: 'flex', fontSize: 30, color: MUTED, letterSpacing: 2 }}>{label}</div>
      <div style={{ display: 'flex', height: 292, alignItems: 'center' }}>{children}</div>
    </div>
  );
}

function Persona({ year, title, color = GOLD }: { year: number; title: string; color?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 390 }}>
      <div style={{ display: 'flex', fontSize: 25, color: MUTED, letterSpacing: 4 }}>{year} 年度人格</div>
      <div style={{ display: 'flex', color, fontSize: Math.min(76, Math.floor(370 / [...title].length)) }}>{title}</div>
    </div>
  );
}

export function reportImage(card: { year: number; hero: string; facts: string[]; title: string }): Promise<Response> {
  return render(
    <Frame label={`AI 年度总结 · ${card.year}`}>
      <div style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: Math.min(146, Math.floor(960 / card.hero.length)), lineHeight: 1.05, letterSpacing: -4 }}>{card.hero}</div>
          <div style={{ display: 'flex', fontSize: 32, color: MUTED, marginTop: 22 }}>{card.facts.join(' · ')}</div>
        </div>
        <Persona year={card.year} title={card.title} />
      </div>
    </Frame>,
  );
}

export function pkImage(card: { year: number; a: string; b: string; score: [number, number] }): Promise<Response> {
  return render(
    <Frame label={`AI 年度 PK · ${card.year}`}>
      <div style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'space-between' }}>
        <Persona year={card.year} title={card.a} />
        <div style={{ display: 'flex', fontSize: 120, letterSpacing: -2 }}>
          {card.score[0]}
          <span style={{ color: MUTED, margin: '0 18px' }}>:</span>
          {card.score[1]}
        </div>
        <Persona year={card.year} title={card.b} color={BLUE} />
      </div>
    </Frame>,
  );
}

export function siteImage(year: number): Promise<Response> {
  return render(
    <Frame label={`AI 年度总结 · ${year}`}>
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 96, lineHeight: 1.2, letterSpacing: -3 }}>
        <div style={{ display: 'flex' }}>你今年用 AI 写代码</div>
        <div style={{ display: 'flex', color: GOLD }}>花了多少？</div>
      </div>
    </Frame>,
  );
}
