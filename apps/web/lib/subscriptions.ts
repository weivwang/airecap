/**
 * The AI subscriptions a person can say they pay for. The list is fixed: what is stored and
 * shown is a set of these ids, never text someone typed.
 */
export interface Subscription {
  id: string;
  name: string;
  /** The colour of its sign on the card. */
  color: string;
}

export const SUBSCRIPTIONS: Subscription[] = [
  { id: 'claude', name: 'Claude', color: '#e76624' },
  { id: 'chatgpt', name: 'ChatGPT', color: '#338ced' },
  { id: 'cursor', name: 'Cursor', color: '#f4f1ea' },
  { id: 'copilot', name: 'GitHub Copilot', color: '#9887ef' },
  { id: 'gemini', name: 'Gemini', color: '#0aac23' },
  { id: 'windsurf', name: 'Windsurf', color: '#7ddcec' },
  { id: 'grok', name: 'Grok', color: '#c9c7d6' },
  { id: 'kimi', name: 'Kimi', color: '#d28e05' },
  { id: 'doubao', name: '豆包', color: '#93c8ff' },
  { id: 'glm', name: '智谱 GLM', color: '#149fb5' },
  { id: 'qwen', name: '通义千问', color: '#eb6263' },
  { id: 'minimax', name: 'MiniMax', color: '#e24d8b' },
  { id: 'codebuddy', name: 'CodeBuddy', color: '#86e294' },
  { id: 'trae', name: 'Trae', color: '#f7cf6b' },
  { id: 'qoder', name: 'Qoder', color: '#cfc6ff' },
];

const KNOWN = new Map(SUBSCRIPTIONS.map((s) => [s.id, s]));

/**
 * The ids in `value` that are on the list, once each, in the list's order. Null when `value` is
 * not a list of strings at all. Used for what a browser sends and for what the database returns.
 */
export function cleanSubscriptions(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string')) return null;
  const chosen = new Set(value as string[]);
  return SUBSCRIPTIONS.filter((s) => chosen.has(s.id)).map((s) => s.id);
}

/** The subscriptions behind `ids`, in the list's order; unknown ids are dropped. */
export function subscriptionsOf(ids: string[]): Subscription[] {
  return (cleanSubscriptions(ids) ?? []).map((id) => KNOWN.get(id)!);
}
