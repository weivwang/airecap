/**
 * The AI subscriptions a person can say they pay for. The list is fixed: what is stored and
 * shown is a set of these ids, never text someone typed.
 */
export interface Subscription {
  id: string;
  name: string;
  /** The colour of its sign on the card: the brand's own, or white for a one-colour logo. */
  color: string;
}

export const SUBSCRIPTIONS: Subscription[] = [
  { id: 'claude', name: 'Claude', color: '#d97757' },
  { id: 'chatgpt', name: 'ChatGPT', color: '#f4f1ea' },
  { id: 'cursor', name: 'Cursor', color: '#f4f1ea' },
  { id: 'copilot', name: 'GitHub Copilot', color: '#f4f1ea' },
  { id: 'gemini', name: 'Gemini', color: '#3186ff' },
  { id: 'windsurf', name: 'Windsurf', color: '#f4f1ea' },
  { id: 'grok', name: 'Grok', color: '#f4f1ea' },
  { id: 'kimi', name: 'Kimi', color: '#1783ff' },
  { id: 'deepseek', name: 'DeepSeek', color: '#4d6bfe' },
  { id: 'doubao', name: 'Doubao', color: '#37e1be' },
  { id: 'glm', name: 'Zhipu GLM', color: '#3859ff' },
  { id: 'qwen', name: 'Qwen', color: '#615ced' },
  { id: 'minimax', name: 'MiniMax', color: '#f0456a' },
  { id: 'codebuddy', name: 'CodeBuddy', color: '#6c4dff' },
  { id: 'opencode', name: 'OpenCode', color: '#f4f1ea' },
  { id: 'trae', name: 'Trae', color: '#32f08c' },
  { id: 'qoder', name: 'Qoder', color: '#2adb5c' },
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
