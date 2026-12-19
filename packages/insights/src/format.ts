import type { ToolId } from '../../scanner/src/schema.ts';

/** Display names for tool ids (ccusage's, plus our own readers'); an id without one is shown as it is. */
const TOOL_NAMES: Record<string, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  opencode: 'OpenCode',
  gemini: 'Gemini CLI',
  antigravity: 'Antigravity',
  copilot: 'Copilot CLI',
  kimi: 'Kimi',
  qwen: 'Qwen',
  dsh: 'DeepSeek',
  zcode: 'ZCode',
  amp: 'Amp',
  droid: 'Droid',
  cline: 'Cline',
  goose: 'Goose',
  kilo: 'Kilo',
  pi: 'Pi',
  grok: 'Grok',
  hermes: 'Hermes',
  codebuff: 'Codebuff',
  openclaw: 'OpenClaw',
  codebuddy: 'CodeBuddy',
  workbuddy: 'WorkBuddy',
};

export function toolName(tool: ToolId): string {
  return TOOL_NAMES[tool] ?? tool;
}

/**
 * A model id as people say it: `anthropic/claude-haiku-4-5-20251001` and
 * `us.anthropic.claude-haiku-4-5-20251001-v1:0` are both `claude-haiku-4-5`.
 */
export function modelName(id: string): string {
  return id
    .slice(id.lastIndexOf('/') + 1)
    .replace(/^(?:[a-z]{2,6}\.)?(?:anthropic|openai|google|meta|amazon|mistral|deepseek)\./, '')
    .replace(/-v\d+(?::\d+)?$/, '')
    .replace(/[-@]\d{8}$/, '');
}

const grouped = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** `$91,035`; cents only below ten dollars. */
export function usd(n: number): string {
  return n < 10 ? `$${n.toFixed(2)}` : `$${grouped.format(Math.round(n))}`;
}

export function int(n: number): string {
  return grouped.format(Math.round(n));
}

/** Chinese magnitude words: `1,150 亿`, `3.2 万亿`, `86 万`. Returns the number and its unit apart. */
export function zhBig(n: number): { value: string; unit: string } {
  const steps: [number, string][] = [
    [1e12, '万亿'],
    [1e8, '亿'],
    [1e4, '万'],
  ];
  for (const [size, unit] of steps) {
    if (n >= size) {
      const v = n / size;
      return { value: v >= 100 ? grouped.format(Math.round(v)) : String(+v.toFixed(1)), unit };
    }
  }
  return { value: grouped.format(Math.round(n)), unit: '' };
}

/** English magnitude letters: `113.7B`, `3.2T`, `860K`. Returns the number and its letter apart. */
export function enBig(n: number): { value: string; unit: string } {
  const steps: [number, string][] = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, unit] of steps) {
    if (n >= size) {
      const v = n / size;
      return { value: v >= 100 ? grouped.format(Math.round(v)) : String(+v.toFixed(1)), unit };
    }
  }
  return { value: grouped.format(Math.round(n)), unit: '' };
}

export function pct(share: number): string {
  const p = share * 100;
  return `${p > 0 && p < 1 ? '<1' : Math.round(p)}%`;
}

/** `2026-10-23` -> `10 月 23 日`. */
export function zhDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)} 月 ${Number(d)} 日`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Month 1..12 as `Jan`..`Dec`. */
export function enMonth(month: number): string {
  return MONTHS[month - 1] ?? '';
}

/** `2026-10-23` -> `Oct 23`. */
export function enDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${enMonth(Number(m))} ${Number(d)}`;
}
