'use client';

import { useState } from 'react';
import { ASK_AI, COMMAND } from '@/lib/site';

/** How long the button keeps saying the text was copied. */
const FEEDBACK_MS = 1800;

/** The command as it appears inside the sentence; kept on one line so `--yes` never splits. */
const RUN = `${COMMAND} --yes`;

const WAYS = [
  { id: 'ai', label: '发给 AI 助手', text: ASK_AI },
  { id: 'terminal', label: '终端', text: COMMAND },
] as const;

/** How to get a receipt: hand a sentence to the coding agent you already use, or run the command yourself. */
export function GetStarted() {
  const [way, setWay] = useState<(typeof WAYS)[number]>(WAYS[0]);
  const [copied, setCopied] = useState(false);
  return (
    <div className="start">
      <div className="seg" role="group">
        {WAYS.map((w) => (
          <button key={w.id} type="button" aria-pressed={w === way} onClick={() => { setWay(w); setCopied(false); }}>
            {w.label}
          </button>
        ))}
      </div>
      <div className={`command ${way.id}`}>
        <code>
          {way.text.includes(RUN) ? (
            <>{way.text.split(RUN)[0]}<span>{RUN}</span>{way.text.split(RUN)[1]}</>
          ) : way.text}
        </code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(way.text);
              setCopied(true);
              setTimeout(() => setCopied(false), FEEDBACK_MS);
            } catch {
              // The text stays on screen to be selected by hand.
            }
          }}
        >
          {copied ? '已复制' : '复制'}
        </button>
      </div>
    </div>
  );
}
