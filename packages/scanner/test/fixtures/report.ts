import type { UsageReport } from '../../src/schema.ts';

export function example(): UsageReport {
  return {
    schema: 1,
    generatedAt: '2025-01-01T00:00:00Z',
    timezone: 'America/New_York',
    range: { from: '2024-01-01', to: '2024-12-31' },
    rows: [{
      date: '2024-02-29', model: 'vendor/model:v1[fast]', tool: 'codex',
      input: 1e15, output: 0, cacheRead: 3, cacheWrite: 5, cost: 0.25,
    }],
    sessions: [{ tool: 'codex', sessions: 1e7 }],
    unpricedModels: ['k3'],
    rhythm: {
      heat: Array.from({ length: 7 }, () => Array<number>(24).fill(1e9)),
      activeMinutes: 527040,
      longestSession: { minutes: 527040, date: '2024-01-01' },
      peakParallel: { sessions: 1e7, date: '2024-12-31' },
      subagentRuns: 1e9, lateNights: 366,
    },
    skipped: 1e12,
  };
}
