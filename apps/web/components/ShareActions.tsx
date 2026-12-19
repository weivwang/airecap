'use client';

import { toBlob } from 'html-to-image';
import { useState, type RefObject } from 'react';
import { track } from '@/lib/track';
import { useT } from './I18n';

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

export function ShareActions({
  card,
  name,
  kind,
  before,
}: {
  card: RefObject<HTMLDivElement | null>;
  name: string;
  /** Which card this is, for the count of what gets shared. */
  kind: string;
  /** Called before the card is turned into an image, to bring it to rest. */
  before?: () => void;
}) {
  const [state, setState] = useState<{ action: Action; ok: boolean } | null>(null);

  async function run(action: Action, work: () => Promise<void>) {
    let ok = true;
    try {
      await work();
    } catch {
      ok = false;
    }
    if (ok) track(['share', `${action}:${kind}`]);
    setState({ action, ok });
    setTimeout(() => setState((s) => (s?.action === action ? null : s)), FEEDBACK_MS);
  }

  const t = useT();
  /** `words` is what the button says idle, after it worked, and after it failed. */
  const label = (action: Action, words: string[]) =>
    (state?.action === action ? (state.ok ? words[1] : words[2]) : words[0]) ?? '';

  return (
    <div className="actions">
      <button
        type="button"
        onClick={() =>
          run('copy', async () => {
            if (!card.current) throw new Error('no card');
            before?.();
            // Safari only allows a clipboard write that starts inside the click, so it gets the promise.
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': cardImage(card.current) })]);
          })
        }
      >
        {label('copy', t.share.copyImage)}
      </button>
      <button
        type="button"
        onClick={() =>
          run('save', async () => {
            if (!card.current) throw new Error('no card');
            before?.();
            const url = URL.createObjectURL(await cardImage(card.current));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${name}.png`;
            a.click();
            URL.revokeObjectURL(url);
          })
        }
      >
        {label('save', t.share.saveImage)}
      </button>
      <button type="button" onClick={() => run('link', () => navigator.clipboard.writeText(window.location.href))}>
        {label('link', t.share.copyLink)}
      </button>
    </div>
  );
}
