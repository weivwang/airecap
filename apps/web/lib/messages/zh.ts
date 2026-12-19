import { zhBig, zhDate } from '@insights/format';
import type { Locale } from '@insights/locale';

/** What a Chinese speaker calls that stretch of the day. */
const dayPart = (hour: number) => (hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 13 ? '中午' : hour < 18 ? '下午' : '晚上');
const twelve = (hour: number) => (hour > 12 ? hour - 12 : hour);
/** One decimal while the number is small, none once it is large. */
const round = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-US') : String(Math.round(n * 10) / 10));
const EARTH_KM = 40_075;
const count = (n: number) => {
  const big = zhBig(n);
  return big.unit ? `${big.value} ${big.unit}` : big.value;
};

/**
 * Every word the site shows, in Chinese. This object is also the shape the other languages
 * follow: `Messages` is its type, so a language that misses a line does not compile.
 */
export const zh = {
  locale: 'zh' as Locale,
  site: 'AI 年度总结',
  description: '把你今年在 AI 编程工具上的用量做成一份年度总结。',
  /** The link that changes language, written in the language it leads to. */
  otherLanguage: { locale: 'en' as Locale, label: 'English' },

  // ── numbers, dates and units ──
  /** A large count as a number and its magnitude word: 1,137 + 亿. */
  big: (n: number) => zhBig(n),
  /** The same in one piece: `1,137 亿`. */
  count,
  tokens: (n: number) => `${count(n)} token`,
  /** What follows a token count split by `big`: `亿 token`. */
  tokenUnit: (magnitude: string) => (magnitude ? `${magnitude} token` : 'token'),
  tokenWord: 'token',
  date: (date: string) => zhDate(date),
  month: (month: number) => `${month} 月`,
  monthRange: (from: number, to: number) => (from === to ? `${from} 月` : `${from}–${to} 月`),
  /** An hour of the day as people say it: `下午 4 点`. */
  hour: (hour: number) => `${dayPart(hour)} ${twelve(hour)} 点`,
  /** The same in the three parts a tile sets apart. */
  hourParts: (hour: number) => ({ before: dayPart(hour), value: String(twelve(hour)), unit: '点' }),
  /** An hour on a chart axis. */
  tick: (hour: number) => `${hour} 点`,
  weekdays: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'],
  weekdayInitials: ['一', '二', '三', '四', '五', '六', '日'],
  days: (n: number | string) => `${n} 天`,
  hours: (n: number | string) => `${n} 小时`,
  /** A count of things with no better word: agents, tokens. */
  items: (n: number | string) => `${n} 个`,
  unit: { days: '天', hours: '小时', nights: '夜', items: '个', agents: '个 Agent' },
  other: '其他',

  card: {
    head: 'AI 使用年度总结',
    sample: '示例',
    qr: '也来盖一座',
    /** The button that turns the slides by itself: what it does while off, and while on. */
    autoplay: ['自动翻页', '暂停自动翻页'],
    tabs: { city: '全年', totals: '用量', rank: '最爱', lights: '作息', street: '每月', site: '并行', books: '产出', signs: '订阅', persona: '人格' },
    city: {
      title: (scale: 'village' | 'town' | 'city') => ['这是我今年', `盖的${{ village: '楼', town: '小镇', city: '城' }[scale]}。`],
      tallest: (date: string) => `${date} · 最高的一栋`,
      others: (n: number) => `其他 ${n} 个`,
      line: (persona: string, days: number, worth: string) => `${persona} · 活跃 ${days} 天 · ${worth}`,
      worth: (usd: string) => `API 折算 ${usd}`,
    },
    /** `tokens` is the year's count with its word: 1,137 亿 token. */
    totals: {
      title: (tokens: string) => ['今年烧掉', `${tokens}。`],
      sessions: '对话次数',
      /** The year's tokens as one line of type: the number, its unit, and what it measures. */
      line: (km: number) => (km >= EARTH_KM ? { n: round(km / EARTH_KM), unit: '圈', label: '排成一行字，可绕地球', laps: true } : { n: round(km), unit: '公里', label: '排成一行字的长度', laps: false }),
      /** Electricity is an estimate, and the number says so. */
      power: (kwh: number, evKm: number) => ({ about: '约', n: round(kwh), unit: '度电', label: `够电动车跑 ${round(evKm)} 公里`, ev: { n: round(evKm), unit: '公里' } }),
    },
    rank: { title: (model: string) => ['今年最爱', model] },
    lights: {
      nights: (n: number) => [`${n} 个凌晨，`, '灯还亮着。'],
      brightest: (hour: string) => [`${hour}，`, '灯最亮。'],
      peakHour: '最活跃',
      busiestDay: '最肝的一天',
      total: '累计使用时长',
    },
    street: {
      changed: (n: number) => ['每月主力模型', `今年换了 ${n} 次。`],
      same: ['每月主力模型', '今年一直没换。'],
      stay: (months: number) => `主力 ${months} 个月`,
    },
    site: {
      title: (n: number) => [`最多 ${n} 个`, 'Agent 同时开工。'],
      agents: '全年派出 Agent',
      subagents: '其中子 Agent',
      longest: '最长一次对话',
    },
    books: {
      /** `whole` is all seven Harry Potter novels; otherwise the first one. */
      title: (n: string, whole: boolean) => ['AI 今年写了', `约 ${n} ${whole ? '套' : '本'}`, whole ? '《哈利·波特》' : '《哈利·波特与魔法石》'],
      written: 'AI 写的 token',
      /** The number and what it counts. */
      read: (n: string): [string, string] => [`${n} 页`, '每写 1 页要先读'],
      /** How long reading it all takes, from minutes. */
      time: (minutes: number) => (minutes >= 525_600 ? `${round(minutes / 525_600)} 年` : minutes >= 1440 ? `${round(minutes / 1440)} 天` : `${round(minutes / 60)} 小时`),
      readTime: '不眠不休才能读完',
    },
    signs: {
      title: (n: number) => (n ? ['今年订阅了', `${n} 个 AI。`] : ['今年一个 AI', '都没订阅。']),
      worth: '按 API 价折算',
      /** The number and what it counts, as the card stacks them. */
      active: (days: number): [string, string] => [`${days} 天`, '活跃天数'],
      pick: '选出你今年订阅的 AI',
      unsaved: '没保存上，再点一次',
    },
    persona: {
      title: (name: string) => ['我的年度人格', name],
      /** The opposite type, by code and name. */
      nemesis: (code: string, name: string) => `天敌 · ${code} ${name}`,
    },
  },

  report: {
    sample: '示例',
    priced: '按 API 标价折算',
    unpriced: '全年用量',
    /** Under the year's conversations and its active days, each set as a number. */
    sessions: '对话次数',
    activeDays: '活跃天数',
    dailySpend: '每日 API 消耗',
    dailyTokens: '每日 Token 消耗',
    busiestDay: '最烧的一天',
    busiestMonth: '最烧的一个月',
    perSession: '平均每次对话',
    longestBreak: '最久没碰 AI',
    models: (n: number) => (n > 1 ? `模型 · 用过 ${n} 个` : '模型'),
    favourite: '最爱',
    favouriteNote: (tokens: string, days: number) => `${tokens} · 用了 ${days} 天`,
    costliest: '花钱最多',
    cheapest: '最便宜',
    dearest: '最贵',
    perMillion: (price: string) => `均价 ${price} / 百万 token`,
    byMonth: '每月最爱',
    hours: '作息',
    peakHour: '最活跃',
    busiestWeekday: '每周最肝',
    lateNights: '凌晨还在跑',
    streak: '最长连续',
    boss: '当老板',
    parallel: '最多同时开工',
    agents: '全年派出 Agent',
    subagents: '其中子 Agent',
    totalTime: '累计使用时长',
    longest: '最长一次对话',
    work: 'AI 干的活',
    wrote: 'AI 写了',
    books: (n: string, whole: boolean) => `约 ${n} ${whole ? '套《哈利·波特》' : '本《哈利·波特与魔法石》'}`,
    read: '每写 1 页要先读',
    pages: '页',
    readTime: '读完 AI 写的，不眠不休要',
    cache: '缓存命中',
    convert: '换算一下',
    laps: '排成一行字，可绕地球',
    lineLength: '排成一行字的长度',
    lineBasis: '每个 token 按 4 个字符、每个字符 2 毫米算',
    power: '估算耗电',
    kwh: '度',
    powerBasis: '粗略估算，不是实测，不同模型差别很大。每千个 token：AI 写的 0.6 瓦时，新读的 0.2 瓦时，重复读的（缓存）0.02 瓦时',
    ev: '够电动车跑',
    evBasis: '按每百公里 15 度电算',
    heatLabel: '一周里每个小时的用量',
    heatAt: (weekday: string, hour: number) => `${weekday} ${hour} 点`,
    replies: '回复',
    times: (n: string) => `${n} 次`,
    /** The link preview's sentence under the title. */
    summary: (year: number, tokens: string, worth: string | null) => `${year} 年用了 ${tokens}${worth ? `，按 API 标价值 ${worth}。` : '。'}`,
  },

  share: {
    copyImage: ['复制图片', '已复制', '复制失败'],
    saveImage: ['保存图片', '已保存', '保存失败'],
    copyLink: ['复制链接', '已复制', '复制失败'],
  },

  footer: {
    versus: '和 TA PK',
    getMine: '生成我的年度总结',
    rank: (n: number) => `排行榜第 ${n} 名`,
    leave: '下榜',
    leaveFailed: '下榜失败',
    nickname: '昵称',
    join: '上榜',
    joinFailed: '上榜失败',
    remove: '删除报告',
    confirmRemove: '确认删除',
  },

  home: {
    title: ['你的 AI 使用', '年度总结'],
    /** Under the way in. The first is left out on a phone, where the box above already says it. */
    facts: ['本地运行', '仅传用量统计，不传代码和对话'],
    /** The last of the facts, a link to the code. */
    source: '查看源代码',
    board: '排行榜',
    sampleLink: '看示例报告',
    sampleTitle: '示例',
    sampleNav: '示例报告',
    notFound: '没找到这份年度总结',
  },

  start: {
    ask: '发给 AI 助手',
    terminal: '终端',
    copy: '复制',
    copied: '已复制',
    /** Over the site's address, for someone who opened it on a phone. */
    onComputer: '在电脑上打开',
    /** The sentence someone pastes to their coding agent; `run` is the command with `--yes`. */
    sentence: (run: string) => `帮我运行 ${run}，然后打开它输出的网址`,
  },

  board: {
    title: '排行榜',
    empty: '还没有人上榜',
    cost: 'API 标价',
    tokens: 'Token',
    streak: '最长连续',
    parallel: 'Agent 峰值',
    activeDays: '活跃天数',
    lateNights: '凌晨开工',
    nights: (n: string) => `${n} 夜`,
  },

  /** The line at the foot of every page. */
  legal: {
    rights: (year: number) => `© ${year} AI 年度总结`,
    privacy: '隐私政策',
    source: '源代码',
  },

  privacy: {
    title: '隐私政策',
    updated: '更新于 2026 年 12 月 19 日',
    /** The last section, which ends in a link to the code. */
    source: { title: '代码开源', body: '命令和网站的代码全部公开。命令读了什么、上传了什么，都可以自己核对。', link: '在 GitHub 上查看源代码' },
    sections: [
      {
        title: '统计在你的电脑上完成',
        body: ['命令只读取 Claude Code、Codex 等 AI 编程工具留在本机的用量记录，在你的电脑上算出汇总数字。'],
        list: [
          '在终端里直接运行：上传前会先告诉你要传什么，等你确认。',
          '加上 --yes：表示你已同意，直接上传。',
          '加上 --out <文件名>：只把结果存到本地，不上传。可以先用它看看要上传的内容。',
        ],
        after: ['统计用到的开源工具 ccusage 会下载一份公开的模型价格表，这一步不发送你的任何数据。'],
      },
      {
        title: '上传的只有汇总统计',
        body: [],
        list: [
          '每天、每个工具、每个模型用了多少 token，以及按 API 标价折算的金额',
          '每个工具的对话次数',
          '一周里各个时段的活跃程度、累计使用时长、最长一次对话的时长和日期、最多同时运行几个 Agent、子 Agent 的运行次数、凌晨还在用的天数',
          '你电脑的时区和统计的起止日期',
        ],
        after: [],
      },
      {
        title: '不会上传',
        body: ['代码、提示词和回复内容、文件名和路径、项目和仓库名、账号和密钥，以及单次对话的明细记录。命令不会发送这些内容；服务器也只接收上面列出的字段，带了别的字段会整份拒收。'],
        list: [],
        after: [],
      },
      {
        title: '谁能看到',
        body: [
          '报告保存在我们的服务器上，上传全程走 HTTPS。拿到链接的人都能打开；链接是随机生成的，很难猜到。',
          '排行榜自愿参加。上榜后，你填的昵称和这份报告对所有人公开，随时可以下榜。',
          '我们不出售这些数据，也不提供给第三方。',
        ],
        list: [],
        after: [],
      },
      {
        title: '删除',
        body: [
          '命令上传后会在浏览器里打开你的报告。在这个浏览器里再次打开报告，点「删除报告」，它就从服务器上删除。不删除的话会一直保留。',
          '删除凭证只存在这个浏览器里。换了浏览器或清除了浏览器数据，就不能自己删除了。',
        ],
        list: [],
        after: [],
      },
      {
        title: '浏览器和网络',
        body: [
          '网站在你的浏览器里只存三样东西：你选的界面语言、管理你自己报告的凭证（删除、上下榜、选订阅），以及你上次来访的日期（只在你的浏览器里用，保证同一天不重复计数）。',
          '我们只记录汇总次数：每天多少人来过、各页面打开了多少次、各按钮点了多少次、命令被下载了多少次，以及访客的大致构成：界面语言、用电脑还是手机、从哪里来（扫了卡片上的二维码、直接打开，或来源网站的域名）。所有次数都是全站合计，不按单份报告统计。不记录你是谁，不记录 IP，也不用 Cookie 识别你（Cookie 只用来记住界面语言）。统计代码是我们自己写的，就在公开的源代码里；没有广告，没有第三方统计或追踪脚本。',
          '网站通过 Cloudflare 提供访问，Cloudflare 会处理你的 IP 地址；我们自己不记录 IP。',
        ],
        list: [],
        after: [],
      },
    ],
  },

  pk: {
    title: 'AI 年度 PK',
    me: '我',
    them: 'TA',
    scan: '扫码做你的总结',
    persona: (year: number) => `${year} 年度人格`,
  },
};

export type Messages = typeof zh;
