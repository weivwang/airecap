'use client';

import { useState } from 'react';
import { COMMAND } from '@/lib/site';

/** How long the button keeps saying the command was copied. */
const FEEDBACK_MS = 1800;

export function CopyCommand() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="command">
      <code>{COMMAND}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(COMMAND);
            setCopied(true);
            setTimeout(() => setCopied(false), FEEDBACK_MS);
          } catch {
            // The command stays on screen to be selected by hand.
          }
        }}
      >
        {copied ? '已复制' : '复制'}
      </button>
    </div>
  );
}
