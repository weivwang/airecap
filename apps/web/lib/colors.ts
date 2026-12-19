/** A colour belongs to a tool, never to its rank. Tools without one fold into "其他". */
export const TOOL_COLORS: Record<string, string> = {
  codex: '#338ced',
  claude: '#e76624',
  antigravity: '#00a888',
  kimi: '#d28e05',
  opencode: '#e24d8b',
  gemini: '#0aac23',
  copilot: '#9887ef',
  qwen: '#eb6263',
  codebuddy: '#149fb5',
  workbuddy: '#a3a51a',
};
/** Everything too small to name, tool or model. */
export const OTHER_COLOR = '#6b6b70';

/**
 * A model's colour comes from its family, so Claude models stay orange and GPT models blue from
 * one person's card to the next; siblings on one card take lighter and darker steps of that hue.
 */
const FAMILIES: [RegExp, string[]][] = [
  [/^claude/, ['#e76624', '#ffb27d', '#a8400c']],
  [/^(gpt|chatgpt|codex|o\d)/, ['#338ced', '#93c8ff', '#1b59a6']],
  [/^gemini/, ['#0aac23', '#86e294', '#06741a']],
  [/^(kimi|moonshot|k\d)/, ['#d28e05', '#f7cf6b', '#8a5d02']],
  [/^deepseek/, ['#9887ef', '#cfc6ff', '#5b49c4']],
  [/^(qwen|qwq)/, ['#eb6263', '#ffb0b0', '#a83334']],
  [/^glm/, ['#149fb5', '#7ddcec', '#0b6676']],
];
/** For models of no family above, handed out in order. */
const SPARE = ['#e24d8b', '#00a888', '#a3a51a'];
/** One colour per model, in the order given. */
export function modelColors(models: string[]): string[] {
  const used = new Map<string[], number>();
  return models.map((model) => {
    const ramp = FAMILIES.find(([family]) => family.test(model.toLowerCase()))?.[1] ?? SPARE;
    const step = used.get(ramp) ?? 0;
    used.set(ramp, step + 1);
    return ramp[step % ramp.length]!;
  });
}
