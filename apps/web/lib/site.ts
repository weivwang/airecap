/** What a visitor types to get their own receipt. The package name is not final. */
export const COMMAND = 'npx ai-wrapped';

/**
 * The same thing as a sentence to paste to a coding agent, for people who never open a terminal.
 * `--yes` skips the question the command asks before uploading: pasting this is the answer.
 */
export const ASK_AI = `帮我运行 ${COMMAND} --yes，然后打开它输出的网址`;

export const SITE_NAME = 'AI 年度小票';
