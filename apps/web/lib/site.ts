/**
 * What a visitor runs to get their own receipt. The site serves its own command-line tool
 * (scripts/pack-cli.mjs), so the command names this site and nothing on the npm registry.
 */
export function command(origin: string): string {
  return `npx ${origin}/cli.tgz`;
}

