/**
 * Roughly how wide `line` sets, in ems: a Chinese character is a square, Latin is about half.
 * Good enough to decide a size or a break before the browser has laid anything out.
 */
export const ems = (line: string) =>
  [...line].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e7f ? 1.02 : c === ' ' ? 0.27 : /[A-Z]/.test(c) ? 0.68 : /[.,:;·'×-]/.test(c) ? 0.32 : 0.5), 0);

/**
 * `line` as a card sets it at `size` in a width of `room` (both in card units): whole when it
 * fits, else broken in two near the middle, after a comma where it has one and at a space where
 * it does not. The break is fixed here, not left to the browser, because the saved image rounds
 * font sizes and would wrap somewhere else.
 */
export function twoLines(line: string, size: number, room: number): string[] {
  if (ems(line) * size <= room) return [line];
  const after = (pattern: RegExp) => [...line.matchAll(pattern)].map((m) => m.index + m[0].length).filter((i) => i < line.length);
  const commas = after(/[，、；。]/g);
  const breaks = commas.length ? commas : after(/ /g);
  const at = breaks.reduce((best, i) => (Math.abs(i - line.length / 2) < Math.abs(best - line.length / 2) ? i : best), line.length);
  return [line.slice(0, at).trim(), line.slice(at).trim()].filter(Boolean);
}

/** The line under the persona card's building: its size and the width it has, in card units. */
export const PERSONA_LINE = { size: 14, room: 350 };
