/**
 * What a visitor runs to get their own report. The site serves its own command-line tool
 * (scripts/pack-cli.mjs), so the command names this site and nothing on the npm registry.
 */
export function command(origin: string): string {
  return `npx ${origin}/cli.tgz`;
}

/** Where anyone can read the code of the command and of the site. */
export const SOURCE_URL = 'https://github.com/weivwang/airecap';

/** What a card's QR code opens: the home page, marked so a scan can be told from a typed address. */
export function scanned(origin: string): string {
  return `${origin}/?s=qr`;
}
