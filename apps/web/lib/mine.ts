/**
 * What this browser knows about the reports it uploaded: the key each upload link carried, and
 * which report is the latest. Kept in localStorage only; the server keeps a hash of the key.
 */

const KEYS = 'ai-wrapped:keys';
const MINE = 'ai-wrapped:mine';

function read<T>(name: string): T | null {
  try {
    return JSON.parse(window.localStorage.getItem(name) ?? 'null') as T | null;
  } catch {
    return null;
  }
}

function write(name: string, value: unknown) {
  try {
    window.localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // Private windows may refuse storage; the page still works for this visit.
  }
}

/**
 * Takes the key out of a fresh upload link (`#k=…`), remembers it for `id`, and removes it from
 * the address bar so a link copied from there never carries it. Returns the key for `id`, if any.
 */
export function claim(id: string): string | null {
  const fresh = new URLSearchParams(window.location.hash.slice(1)).get('k');
  if (fresh) {
    write(KEYS, { ...(read<Record<string, string>>(KEYS) ?? {}), [id]: fresh });
    write(MINE, { id, plan: read<Mine>(MINE)?.plan ?? null });
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return read<Record<string, string>>(KEYS)?.[id] ?? null;
}

export interface Mine {
  id: string;
  /** The subscription picked on that report, to carry into a comparison. */
  plan: number | null;
}

/** The report this browser uploaded most recently. */
export function mine(): Mine | null {
  const value = read<Mine>(MINE);
  return value && typeof value.id === 'string' ? value : null;
}

export function rememberPlan(id: string, plan: number) {
  if (mine()?.id === id) write(MINE, { id, plan });
}

/** Called after the owner deletes report `id`. */
export function forget(id: string) {
  const keys = read<Record<string, string>>(KEYS) ?? {};
  delete keys[id];
  write(KEYS, keys);
  if (mine()?.id === id) {
    try {
      window.localStorage.removeItem(MINE);
    } catch {
      // Nothing to forget.
    }
  }
}
