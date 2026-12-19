/**
 * What the site counts about its own use: how many times a thing happened on a day. An event is a
 * name from the fixed lists here and nothing else, so a count can never say who did it. The only
 * free text is the host a visit came from, and that is a bare host name.
 */

export const PAGES = ['home', 'demo', 'report_owner', 'report_visitor', 'board', 'pk', 'privacy', 'other'] as const;
/** A browser's first page of the day, by language and by where it is read. */
export const VISITORS = ['zh-desktop', 'zh-phone', 'en-desktop', 'en-phone'] as const;
/** What was copied to get started: the sentence for an agent, the command, or on a phone the site's address. */
export const COPIES = ['ai', 'terminal', 'site'] as const;
export const SHARE_ACTIONS = ['copy', 'save', 'link'] as const;
export const CARDS = ['city', 'totals', 'rank', 'lights', 'street', 'site', 'books', 'signs', 'persona', 'pk'] as const;
/** Where a visit came from when it is not another site: the QR code on a card, or nowhere we can tell. */
export const SOURCES = ['qr', 'direct', 'other'] as const;

/** What a page may report. */
export const PAGE_EVENTS = ['view', 'visitor', 'source', 'copy_command', 'share', 'get_mine'] as const;
/** What only the server counts, where it happens. */
export const SERVER_EVENTS = ['cli', 'upload', 'delete', 'board_join', 'board_leave'] as const;

export type EventName = (typeof PAGE_EVENTS)[number] | (typeof SERVER_EVENTS)[number];
/** A name and the one thing told about it (empty when there is nothing to tell). */
export type Event = [name: EventName, dim: string];

const HOST = /^[a-z0-9](?:[a-z0-9.-]{0,58}[a-z0-9])?$/;
const has = (list: readonly string[], value: string) => list.includes(value);

/** An event a page sent, if it is one of the things a page may count; anything else is null. */
export function cleanEvent(input: unknown): Event | null {
  if (!Array.isArray(input) || input.length !== 2) return null;
  const [name, dim] = input as unknown[];
  if (typeof name !== 'string' || typeof dim !== 'string') return null;
  switch (name) {
    case 'view':
      return has(PAGES, dim) ? [name, dim] : null;
    case 'visitor':
      return has(VISITORS, dim) ? [name, dim] : null;
    case 'source':
      return has(SOURCES, dim) || HOST.test(dim) ? [name, dim] : null;
    case 'copy_command':
      return has(COPIES, dim) ? [name, dim] : null;
    case 'share': {
      const [action, card, ...rest] = dim.split(':');
      return rest.length === 0 && has(SHARE_ACTIONS, action ?? '') && has(CARDS, card ?? '') ? [name, dim] : null;
    }
    case 'get_mine':
      return dim === '' ? [name, dim] : null;
    default:
      return null;
  }
}
