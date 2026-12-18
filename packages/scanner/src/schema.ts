/**
 * The contract between the local scanner and everything downstream (the site, the share card,
 * the leaderboard). The scanner turns each tool's local logs into `UsageEvent`s; one aggregator
 * turns events into a `UsageReport`. Only the report ever leaves the machine.
 *
 * Privacy rule the types enforce: a report holds numbers, dates, tool ids and model ids. No
 * prompt or reply text, no file path, no project or repository name, no session id.
 *
 * Money is deliberately absent. Cost is computed downstream from `rows` and one price table, so
 * a price correction never needs a rescan.
 */

export const SCHEMA_VERSION = 1;

/** A tool whose local logs a reader understands. Adding a tool = one reader + one id here. */
export type ToolId = 'claude-code' | 'codex' | 'opencode' | 'cursor' | 'gemini-cli' | 'antigravity';

/** Priority processing ("fast mode") is billed at a different rate, so it is part of a row's key. */
export type Tier = 'standard' | 'fast';

/**
 * One model response, normalized across vendors. Token fields never overlap:
 * `input` excludes everything counted in `cacheRead` / `cacheWrite*`, whatever the vendor's own
 * convention is (OpenAI reports cached tokens inside input; a reader subtracts them).
 */
export interface UsageEvent {
  /** Epoch milliseconds of the response. */
  ts: number;
  tool: ToolId;
  /** Model id exactly as logged, e.g. `claude-opus-5-5`, `gpt-6.3-astra`. */
  model: string;
  tier: Tier;
  /**
   * Opaque key grouping events of one conversation. Used only for session statistics and never
   * written to the report.
   */
  sessionKey: string;
  /** True when the response was produced by a sub-agent the main conversation spawned. */
  subagent: boolean;
  /**
   * Opaque key of the sub-agent run this event belongs to (one per spawned sub-agent), or null.
   * Used only to count runs.
   */
  subagentKey: string | null;
  input: number;
  cacheRead: number;
  /** Cache writes billed at the short-lived rate (Anthropic 5-minute). Other vendors: all writes. */
  cacheWrite: number;
  /** Cache writes billed at the long-lived rate (Anthropic 1-hour). 0 for other vendors. */
  cacheWrite1h: number;
  /** Output tokens including reasoning tokens. */
  output: number;
}

/** A reader finds one tool's logs under the given roots and yields its events. */
export interface Reader {
  tool: ToolId;
  /**
   * Directories searched when the user passes none: the tool's default home, the tool's own
   * environment override, and conventional sibling homes.
   */
  defaultRoots(env: NodeJS.ProcessEnv, homeDir: string): string[];
  /**
   * Yields every usage event found under `roots`, each response exactly once even when the logs
   * repeat it. `since`/`until` are epoch-ms bounds (inclusive / exclusive); a reader may skip a
   * file it can prove lies wholly outside them. Unreadable or malformed input is counted in
   * `stats.skipped`, never thrown.
   */
  read(roots: string[], opts: ReadOptions): AsyncIterable<UsageEvent>;
}

export interface ReadOptions {
  since: number;
  until: number;
  stats: ReadStats;
  /** Called as files are finished, for a progress line. */
  onProgress?: (done: number, total: number) => void;
}

export interface ReadStats {
  files: number;
  /** Lines or records that could not be read. */
  skipped: number;
}

/** Usage of one model on one local calendar day in one tool at one tier. */
export interface UsageRow {
  /** Local calendar date, `YYYY-MM-DD`, in `UsageReport.timezone`. */
  date: string;
  tool: ToolId;
  model: string;
  tier: Tier;
  requests: number;
  input: number;
  cacheRead: number;
  cacheWrite: number;
  cacheWrite1h: number;
  output: number;
}

export interface ToolSummary {
  tool: ToolId;
  sessions: number;
  requests: number;
}

export interface UsageReport {
  schema: typeof SCHEMA_VERSION;
  /** ISO-8601 instant the scan finished. */
  generatedAt: string;
  /** IANA zone of the machine, e.g. `Asia/Shanghai`. Every date and hour below is in this zone. */
  timezone: string;
  /** First and last local date the scan covered (the requested window, not the data's extent). */
  range: { from: string; to: string };
  /** Sorted by date, then tool, model, tier. */
  rows: UsageRow[];
  /** One entry per tool that produced at least one event. */
  tools: ToolSummary[];
  /**
   * Responses per local weekday and hour: `heat[weekday][hour]`, weekday 0 = Monday,
   * 7 arrays of 24 integers.
   */
  heat: number[][];
  /**
   * Time spent with at least one response in flight, estimated as the number of distinct
   * 5-minute slots that contain a response, times 5.
   */
  activeMinutes: number;
  /** The longest single conversation, first response to last, with gaps over 30 minutes cut out. */
  longestSession: { minutes: number; date: string } | null;
  /**
   * The most conversations with a response inside the same 5-minute slot (sub-agents excluded):
   * how many agents were running at once at the busiest moment.
   */
  peakParallel: { sessions: number; date: string } | null;
  /** Sub-agent runs spawned over the window. */
  subagentRuns: number;
  /**
   * The latest night: among responses between 00:00 and 05:59 local, the one with the latest
   * clock time. `time` is `HH:MM`.
   */
  latestNight: { time: string; date: string } | null;
  /** What the scan could not read, so an incomplete report says so. */
  skipped: number;
}
