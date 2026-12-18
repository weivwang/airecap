interface Manifest {
  days: number;
  tools: number;
  rhythm: boolean;
}

const english = {
  manifest: ({ days, tools, rhythm }: Manifest) => [
    `Uploads totals only: daily usage for ${tools} ${tools === 1 ? 'tool' : 'tools'} over ${days} ${days === 1 ? 'day' : 'days'}${rhythm ? ', plus when you were active' : ''}.`,
    'Conversation text, file paths, project names and session IDs are not included.',
  ].join('\n'),
  prompt: 'Upload and open your report? [Y/n] ',
  cancelled: 'Nothing was sent.',
  nonInteractive: 'Nothing was sent. Add --yes to upload.',
  failure: (status: number | 'network') =>
    `Could not upload (${status}). Add --out report.json to keep the result locally.`,
  invalidSite: 'Use a site URL that starts with http:// or https://.',
};

const chinese = {
  manifest: ({ days, tools, rhythm }: Manifest) => [
    `将上传汇总数字：${days} 天、${tools} 个工具的每日用量${rhythm ? '，以及活跃时段分布' : ''}。`,
    '不包含对话内容、文件路径、项目名称或会话 ID。',
  ].join('\n'),
  prompt: '上传并打开你的报告？[Y/n] ',
  cancelled: '未发送任何数据。',
  nonInteractive: '未发送任何数据。加上 --yes 可直接上传。',
  failure: (status: number | 'network') =>
    `上传失败（${status === 'network' ? '网络错误' : status}）。可加上 --out report.json 将结果保存到本地。`,
  invalidSite: '请使用 http:// 或 https:// 开头的网址。',
};

export function messages(env: NodeJS.ProcessEnv) {
  const locale = env.LC_ALL || env.LC_MESSAGES || env.LANG || '';
  return locale.startsWith('zh') ? chinese : english;
}
