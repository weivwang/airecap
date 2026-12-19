# Project rules

A year-in-review for AI coding tools: one command scans local usage, a page shows it, a set of share
cards get posted. Independent project; unrelated to any other codebase on this machine.

## Hard rules (owner decisions, 2026-12-18)

- **Open source.** Everything that touches a user's data is in this repo under MIT.
- **No session information is stored, anywhere.** Only a `UsageReport`
  (`packages/scanner/src/schema.ts`) leaves a machine: numbers, dates, tool ids, model ids. No
  prompt or reply text, path, project name or session id — not in the report, a log, a database
  row or an error message. A server accepts a report only against that schema's allowlist.
  Beside a report the server keeps only the hash of its owner key and, if the owner lists it on
  the board, the name they typed.
- **The site counts its own use as daily totals and nothing else** (`apps/web/lib/events.ts`): a
  name from a fixed list (`event-names.ts`) and how many times it happened that day, site-wide.
  No row per visit, no visitor id, IP address, User-Agent or report id; no third-party analytics.
  A new thing to count is a new name on that list and a line in the privacy policy.
- **Tokens and cost for every tool ccusage supports come from ccusage** (`DO_NOT_TRACK=1`).
  Never write a second token parser for a supported tool. A tool ccusage does not support gets
  its own reader under `packages/scanner/src/readers` and yields tokens at cost 0 (no list price).
  The scanner automatically drops that reader's usage and session counts once ccusage reports
  the tool. The reader continues to supply timing.

## Conventions

- UI: as little on screen as possible. No explanatory subtitles, no internal terms, no ids.
- User-facing Chinese copy is reviewed before it ships; persona titles must be something a person
  is happy to post under their own name.
- `npm test` and `npm run typecheck` pass before a commit. Fixtures are synthetic; a real scan
  result is never committed.
