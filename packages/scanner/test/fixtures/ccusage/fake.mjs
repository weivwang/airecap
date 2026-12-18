const { DO_NOT_TRACK, CLAUDE_CONFIG_DIR, FAKE_MODE, EXPECT_ROOTS } = process.env;
if (FAKE_MODE === 'echo') {
  console.log(JSON.stringify({ DO_NOT_TRACK, CLAUDE_CONFIG_DIR, args: process.argv.slice(2) }));
} else if (FAKE_MODE === 'large') {
  console.log(JSON.stringify({ text: 'x'.repeat(4 * 1024 * 1024) }));
} else if (FAKE_MODE === 'invalid') {
  console.log('invalid private-prompt-sentinel');
} else if (FAKE_MODE === 'fail' || DO_NOT_TRACK !== '1' ||
           (EXPECT_ROOTS !== undefined && EXPECT_ROOTS !== (CLAUDE_CONFIG_DIR ?? ''))) {
  console.error('/private-project-sentinel/private-session-period');
  console.log('{"daily":[]}');
  process.exitCode = 17;
} else if (FAKE_MODE === 'empty') {
  console.log('{}');
} else if (FAKE_MODE === 'codebuddy') {
  console.log(JSON.stringify({
    daily: [{
      period: '2024-06-02', agents: [{ agent: 'codebuddy', modelBreakdowns: [{
        modelName: 'priced', inputTokens: 42, outputTokens: 3, cacheCreationTokens: 1, cacheReadTokens: 0, cost: 1.5,
      }] }],
    }],
    session: [{ agent: 'codebuddy', period: 'private-session-period' }],
  }));
} else {
  console.error('private-prompt-sentinel');
  console.log(JSON.stringify({
    daily: [{
      period: '2024-06-02', agent: 'all', totalCost: 99,
      agents: [{ agent: 'kimi', modelBreakdowns: [{
        modelName: 'k3', inputTokens: 13, outputTokens: 2, cacheCreationTokens: 5, cacheReadTokens: 8, cost: 0,
      }] }],
    }],
    session: [{ agent: 'kimi', period: 'private-session-period' }],
    totals: { unpricedModels: ['k3'] },
  }));
}
