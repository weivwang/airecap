/**
 * The contract between the local scan and everything downstream (the site, the share card, the
 * leaderboard). Only a `UsageReport` ever leaves the machine.
 *
 * Privacy rule, enforced by these types and re-checked by the server against the same allowlist:
 * a report holds numbers, dates, tool ids and model ids. No prompt or reply text, no file path,
 * no project or repository name, no session id. Nothing about a single conversation is stored
 * anywhere; a conversation contributes only to counts.
 *
 * ccusage runs locally with DO_NOT_TRACK=1 and is the only source of tokens, cost and session
 * counts for every tool it supports. Our readers supply response timing. For tools ccusage
 * does not support, a reader under packages/scanner/src/readers also supplies tokens at cost
 * 0 (no list price). Its usage and session counts are dropped once ccusage reports the tool.
 */

export const SCHEMA_VERSION = 1;

/** A tool id as ccusage names it: `claude`, `codex`, `opencode`, `kimi`, ... An open set. */
export type ToolId = string;

/** Usage of one model on one local calendar day in one tool. */
export interface UsageRow {
  /** Local calendar date, `YYYY-MM-DD`, in `UsageReport.timezone`. */
  date: string;
  tool: ToolId;
  /** Model id as the tool logged it. */
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** What this usage costs at list API prices, in USD; 0 for a model in `unpricedModels`. */
  cost: number;
}

export interface ToolSessions {
  tool: ToolId;
  /** Conversations in the window. */
  sessions: number;
}

/** When the work happened. Built from response timestamps of the tools a timing reader covers. */
export interface Rhythm {
  /**
   * Responses per local weekday and hour: `heat[weekday][hour]`, weekday 0 = Monday,
   * 7 arrays of 24 integers.
   */
  heat: number[][];
  /**
   * Time with at least one response in flight, estimated as the number of distinct 5-minute
   * slots that contain a response, times 5.
   */
  activeMinutes: number;
  /** The longest single conversation, first response to last, with gaps over 30 minutes cut out. */
  longestSession: { minutes: number; date: string } | null;
  /**
   * The most agents with a response inside the same 5-minute slot, conversations and the
   * sub-agents they spawned alike: how many were running at once at the busiest moment.
   */
  peakParallel: { sessions: number; date: string } | null;
  /** Sub-agent runs spawned over the window. */
  subagentRuns: number;
  /** Local calendar dates with at least one response between 00:00 and 04:59. */
  lateNights: number;
}

export interface UsageReport {
  schema: typeof SCHEMA_VERSION;
  /** ISO-8601 instant the scan finished. */
  generatedAt: string;
  /** IANA zone of the machine, e.g. `Asia/Shanghai`. Every date and hour is in this zone. */
  timezone: string;
  /** First and last local date the scan covered (the requested window, not the data's extent). */
  range: { from: string; to: string };
  /** Sorted by date, then tool, then model. */
  rows: UsageRow[];
  /** One entry per tool with at least one conversation, sorted by tool. */
  sessions: ToolSessions[];
  /** Sorted models with no list price, including those from our own usage readers. Cost is 0. */
  unpricedModels: string[];
  /** Null when no timing reader found any response in the window. */
  rhythm: Rhythm | null;
  /** Lines or files the timing readers could not read, so an incomplete report says so. */
  skipped: number;
}

/**
 * One model response. Readers for tools supported by ccusage supply timing only.
 * The two keys exist only to count, stay in memory, and are never written to a report.
 */
export interface TimingEvent {
  /** Epoch milliseconds of the response. */
  ts: number;
  tool: ToolId;
  /** Opaque key grouping the events of one conversation. */
  sessionKey: string;
  /** True when a sub-agent the conversation spawned produced the response. */
  subagent: boolean;
  /** Opaque key of the sub-agent run (one per spawned sub-agent), or null. */
  subagentKey: string | null;
  /** Set only by a reader for a tool ccusage does not cover. */
  usage?: { model: string; input: number; output: number; cacheRead: number; cacheWrite: number };
}

/** A timing reader finds one tool's logs under the given roots and yields its responses. */
export interface Reader {
  tool: ToolId;
  /** Human name for progress and summary lines. */
  label: string;
  /**
   * Directories searched when the user passes none: the tool's default home, the tool's own
   * environment override, and conventional sibling homes.
   */
  defaultRoots(env: NodeJS.ProcessEnv, homeDir: string): string[];
  /**
   * Yields every response found under `roots`, each exactly once even when the logs repeat it.
   * `since`/`until` are epoch-ms bounds (inclusive / exclusive); a reader may skip a file it can
   * prove lies wholly outside them. Unreadable or malformed input is counted in `stats.skipped`,
   * never thrown.
   */
  read(roots: string[], opts: ReadOptions): AsyncIterable<TimingEvent>;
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
