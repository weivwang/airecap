'use client';

import { useState } from 'react';

/** How long the button keeps saying the text was copied. */
const FEEDBACK_MS = 1800;

const WAYS = [
  { id: 'ai', label: '发给 AI 助手' },
  { id: 'terminal', label: '终端' },
] as const;

export interface Start {
  /** The command to run in a terminal. */
  command: string;
  /** A sentence that asks a coding agent to run it. */
  ask: string;
}

/** How to get a receipt: hand a sentence to the coding agent you already use, or run the command yourself. */
export function GetStarted({ start }: { start: Start }) {
  const [way, setWay] = useState<(typeof WAYS)[number]>(WAYS[0]);
  const text = way.id === 'ai' ? start.ask : start.command;
  // Inside the sentence the command stays on one line, so `--yes` never splits from it.
  const run = `${start.command} --yes`;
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
          {text.includes(run) ? (
            <>{text.split(run)[0]}<span>{run}</span>{text.split(run)[1]}</>
          ) : text}
        </code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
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
