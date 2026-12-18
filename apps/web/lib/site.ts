/**
 * What a visitor runs to get their own receipt. The site serves its own command-line tool
 * (scripts/pack-cli.mjs), so the command names this site and nothing on the npm registry.
 */
export function command(origin: string): string {
  return `npx ${origin}/cli.tgz`;
}

/**
 * The same thing as a sentence to paste to a coding agent, for people who never open a terminal.
 * `--yes` skips the question the command asks before uploading: pasting this is the answer.
 */
export function askAgent(origin: string): string {
  return `帮我运行 ${command(origin)} --yes，然后打开它输出的网址`;
}

export const SITE_NAME = 'AI 年度小票';
