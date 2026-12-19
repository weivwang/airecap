'use client';

import { useState } from 'react';
import { track } from '@/lib/track';
import { useT } from './I18n';

/** How long the button keeps saying the text was copied. */
const FEEDBACK_MS = 1800;

const WAYS = ['ai', 'terminal'] as const;

export interface Start {
  /** The command to run in a terminal. */
  command: string;
  /** This site's address. */
  site: string;
  /** The visitor is on a phone, where the command cannot run. */
  phone: boolean;
}

/** On a phone there is nothing to run: the address to open on a computer, and a button that copies it. */
function OnComputer({ site }: { site: string }) {
  const t = useT();
  const [state, setState] = useState(0);
  return (
    <div className="start">
      <p className="label">{t.start.onComputer}</p>
      <div className="command">
        <code>{site.replace(/^https?:\/\//, '')}</code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(site);
              setState(1);
              track(['copy_command', 'site']);
            } catch {
              setState(2);
            }
            setTimeout(() => setState(0), FEEDBACK_MS);
          }}
        >
          {t.share.copyLink[state]}
        </button>
      </div>
    </div>
  );
}

/** How to get a report: hand a sentence to the coding agent you already use, or run the command yourself. */
export function GetStarted({ start }: { start: Start }) {
  return start.phone ? <OnComputer site={start.site} /> : <Command start={start} />;
}

function Command({ start }: { start: Start }) {
  const t = useT();
  const [way, setWay] = useState<(typeof WAYS)[number]>(WAYS[0]);
  // `--yes` skips the question the command asks before uploading: pasting the sentence is the answer.
  // Inside the sentence the command stays on one line, so `--yes` never splits from it.
  const run = `${start.command} --yes`;
  const text = way === 'ai' ? t.start.sentence(run) : start.command;
  const [copied, setCopied] = useState(false);
  return (
    <div className="start">
      <div className="seg" role="group">
        {WAYS.map((w) => (
          <button key={w} type="button" aria-pressed={w === way} onClick={() => { setWay(w); setCopied(false); }}>
            {w === 'ai' ? t.start.ask : t.start.terminal}
          </button>
        ))}
      </div>
      <div className={`command ${way}`}>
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
              track(['copy_command', way]);
              setTimeout(() => setCopied(false), FEEDBACK_MS);
            } catch {
              // The text stays on screen to be selected by hand.
            }
          }}
        >
          {copied ? t.start.copied : t.start.copy}
        </button>
      </div>
    </div>
  );
}
