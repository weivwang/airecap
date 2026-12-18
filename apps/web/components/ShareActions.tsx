'use client';

import { toBlob } from 'html-to-image';
import { useState, type RefObject } from 'react';

type Action = 'copy' | 'save' | 'link';

/** How long a button keeps saying what just happened. */
const FEEDBACK_MS = 1800;
/** Up to 500 CSS px wide on screen; three times that stays sharp in a phone feed. */
const EXPORT_SCALE = 3;

async function cardImage(node: HTMLElement): Promise<Blob> {
  // Square corners in the file: a chat app paints transparent corners black.
  const blob = await toBlob(node, { pixelRatio: EXPORT_SCALE, style: { borderRadius: '0' } });
  if (!blob) throw new Error('empty image');
  return blob;
}

export function ShareActions({ card, name }: { card: RefObject<HTMLDivElement | null>; name: string }) {
  const [state, setState] = useState<{ action: Action; ok: boolean } | null>(null);

  async function run(action: Action, work: () => Promise<void>) {
    let ok = true;
    try {
      await work();
    } catch {
      ok = false;
    }
    setState({ action, ok });
    setTimeout(() => setState((s) => (s?.action === action ? null : s)), FEEDBACK_MS);
  }

  const label = (action: Action, idle: string, done: string, failed: string) =>
    state?.action === action ? (state.ok ? done : failed) : idle;

  return (
    <div className="actions">
      <button
        type="button"
        onClick={() =>
          run('copy', async () => {
            if (!card.current) throw new Error('no card');
            // Safari only allows a clipboard write that starts inside the click, so it gets the promise.
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': cardImage(card.current) })]);
          })
        }
      >
        {label('copy', '复制图片', '已复制', '复制失败')}
      </button>
      <button
        type="button"
        onClick={() =>
          run('save', async () => {
            if (!card.current) throw new Error('no card');
            const url = URL.createObjectURL(await cardImage(card.current));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${name}.png`;
            a.click();
            URL.revokeObjectURL(url);
          })
        }
      >
        {label('save', '保存图片', '已保存', '保存失败')}
      </button>
      <button type="button" onClick={() => run('link', () => navigator.clipboard.writeText(window.location.href))}>
        {label('link', '复制链接', '已复制', '复制失败')}
      </button>
    </div>
  );
}
