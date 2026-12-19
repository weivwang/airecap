import type { Event } from './event-names';

/**
 * Tells the site that something happened on this page, to be added to the day's count. It sends
 * the event's name and nothing about the visitor; if it cannot be sent, nothing else is affected.
 */
export function track(...events: Event[]) {
  try {
    navigator.sendBeacon('/api/events', JSON.stringify(events));
  } catch {
    // A count that did not go out is only a count.
  }
}
