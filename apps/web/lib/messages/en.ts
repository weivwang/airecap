import { enBig, enDate, enMonth } from '@insights/format';
import type { Messages } from './zh';

const round = (n: number) => (n >= 100 ? Math.round(n).toLocaleString('en-US') : String(Math.round(n * 10) / 10));
const EARTH_KM = 40_075;
const MILES_PER_KM = 0.621;
const count = (n: number) => {
  const big = enBig(n);
  return `${big.value}${big.unit}`;
};
/** `1 day`, `2 days`; the number may already be text such as `1,223`. */
const many = (n: number | string, word: string) => `${n} ${word}${String(n) === '1' ? '' : 's'}`;
const clock = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;

export const en: Messages = {
  locale: 'en',
  site: 'AI Year in Review',
  description: 'Your year of AI coding tools, as cards you can share.',
  otherLanguage: { locale: 'zh', label: '中文' },

  big: (n) => enBig(n),
  count,
  tokens: (n) => `${count(n)} tokens`,
  tokenUnit: (magnitude) => `${magnitude} tokens`.trim(),
  tokenWord: 'tokens',
  date: (date) => enDate(date),
  month: (month) => enMonth(month),
  monthRange: (from, to) => (from === to ? enMonth(from) : `${enMonth(from)}–${enMonth(to)}`),
  hour: clock,
  hourParts: (hour) => ({ before: '', value: String(hour % 12 || 12), unit: hour < 12 ? 'AM' : 'PM' }),
  tick: (hour) => `${hour % 12 || 12}${hour < 12 ? 'a' : 'p'}`,
  weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  weekdayInitials: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
  days: (n) => many(n, 'day'),
  hours: (n) => many(n, 'hour'),
  items: (n) => String(n),
  unit: { days: 'days', hours: 'hours', nights: 'nights', items: '', agents: 'agents' },
  other: 'Other',

  card: {
    head: 'AI YEAR IN REVIEW',
    sample: 'Sample',
    qr: 'Build yours',
    autoplay: ['Play slideshow', 'Pause slideshow'],
    tabs: { city: 'Year', totals: 'Usage', rank: 'Models', lights: 'Hours', street: 'Months', site: 'Agents', books: 'Output', signs: 'Plans', persona: 'Type' },
    city: {
      title: (scale) => [`The ${{ village: 'block', town: 'town', city: 'city' }[scale]} I built`, 'this year.'],
      tallest: (date) => `${date} · tallest tower`,
      others: (n) => many(n, 'other'),
      line: (persona, days, worth) => `${persona} · ${many(days, 'active day')} · ${worth}`,
      worth: (usd) => `${usd} at API prices`,
    },
    totals: {
      title: (tokens) => ['This year I burned', `${tokens}.`],
      sessions: 'Sessions',
      line: (km) => (km >= EARTH_KM ? { n: round(km / EARTH_KM), unit: round(km / EARTH_KM) === '1' ? 'lap' : 'laps', label: 'around Earth, in one line', laps: true } : { n: round(km * MILES_PER_KM), unit: 'mi', label: 'as one line of text', laps: false }),
      power: (kwh, evKm) => ({ about: '~', n: round(kwh), unit: 'kWh', label: `about ${round(evKm * MILES_PER_KM)} mi in an EV`, ev: { n: round(evKm * MILES_PER_KM), unit: 'miles' } }),
    },
    rank: { title: (model) => ['Favorite this year', model] },
    lights: {
      nights: (n) => [`${many(n, 'late night')},`, 'lights still on.'],
      brightest: (hour) => ['My lights peak', `at ${hour}.`],
      peakHour: 'Peak hour',
      busiestDay: 'Busiest weekday',
      total: 'Total time',
    },
    street: {
      changed: (n) => ['My main model changed', `${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`} this year.`],
      same: ['Same main model', 'all year long.'],
      stay: (months) => `#1 for ${many(months, 'month')}`,
    },
    site: {
      title: (n) => [`Up to ${many(n, 'agent')}`, 'working at once.'],
      agents: 'Agents sent out',
      subagents: 'Of those, subagents',
      longest: 'Longest session',
    },
    books: {
      title: (n, whole) => [whole ? 'AI wrote the 7' : 'AI wrote the first', whole ? 'Harry Potter books' : 'Harry Potter book', n === '1' ? 'about once.' : `about ${n} times over.`],
      written: 'Tokens written',
      read: (n) => [`${n} pages`, 'Read per page written'],
      time: (minutes) => (minutes >= 525_600 ? `${round(minutes / 525_600)} years` : minutes >= 1440 ? `${round(minutes / 1440)} days` : `${round(minutes / 60)} hours`),
      readTime: 'Nonstop reading',
    },
    signs: {
      title: (n) => (n ? ['This year I paid for', `${many(n, 'AI plan')}.`] : ['This year I paid for', 'no AI plans.']),
      worth: 'At API prices',
      active: (days) => [String(days), 'Active days'],
      pick: 'Pick the AI plans you paid for this year',
      unsaved: 'Not saved. Try again.',
    },
    persona: {
      title: (name) => ['My AI type', name],
      nemesis: (code, name) => `Nemesis: ${code} ${name}`,
    },
  },

  report: {
    sample: 'Sample',
    priced: 'at API prices',
    unpriced: 'usage this year',
    sessions: 'sessions',
    activeDays: 'active days',
    dailySpend: 'Daily API spend',
    dailyTokens: 'Daily tokens',
    busiestDay: 'Biggest day',
    busiestMonth: 'Biggest month',
    perSession: 'Per session',
    longestBreak: 'Longest break',
    models: (n) => (n > 1 ? `Models · ${n} used` : 'Model'),
    favourite: 'Favorite',
    favouriteNote: (tokens, days) => `${tokens} · used on ${many(days, 'day')}`,
    costliest: 'Top spend',
    cheapest: 'Cheapest',
    dearest: 'Priciest',
    perMillion: (price) => `${price} per million tokens`,
    byMonth: 'Favorite by month',
    hours: 'Hours',
    peakHour: 'Peak hour',
    busiestWeekday: 'Busiest weekday',
    lateNights: 'Past midnight',
    streak: 'Longest streak',
    boss: 'Playing boss',
    parallel: 'Peak parallel',
    agents: 'Agents sent out',
    subagents: 'Of those, subagents',
    totalTime: 'Total time',
    longest: 'Longest session',
    work: 'What AI did',
    wrote: 'AI wrote',
    books: (n, whole) => `about ${n}× ${whole ? 'the whole Harry Potter series' : 'the first Harry Potter book'}`,
    read: 'Pages read per page written',
    pages: 'pages',
    readTime: 'To read what AI wrote, nonstop',
    cache: 'Cache hit rate',
    convert: 'Put another way',
    laps: 'In one line of text, around Earth',
    lineLength: 'In one line of text',
    lineBasis: '4 characters per token, 2 mm per character',
    power: 'Estimated electricity',
    kwh: 'kWh',
    powerBasis: 'A rough estimate, not a measurement; it varies a lot by model. Per 1,000 tokens: 0.6 Wh written, 0.2 Wh read, 0.02 Wh read from cache',
    ev: 'Enough to drive an EV',
    evBasis: 'At about 4.1 miles per kWh',
    heatLabel: 'Usage by hour of the week',
    heatAt: (weekday, hour) => `${weekday} ${clock(hour)}`,
    replies: 'Replies',
    times: (n) => n,
    summary: (year, tokens, worth) => `Used ${tokens} in ${year}${worth ? `, worth ${worth} at API prices.` : '.'}`,
  },

  share: {
    copyImage: ['Copy image', 'Copied', 'Copy failed'],
    saveImage: ['Save image', 'Saved', 'Save failed'],
    copyLink: ['Copy link', 'Copied', 'Copy failed'],
  },

  footer: {
    versus: 'Compare with mine',
    getMine: 'Build mine',
    rank: (n) => `#${n} on the leaderboard`,
    leave: 'Leave',
    leaveFailed: 'Could not leave',
    nickname: 'Nickname',
    join: 'Join',
    joinFailed: 'Could not join',
    remove: 'Delete report',
    confirmRemove: 'Confirm delete',
  },

  home: {
    title: ['Your AI', 'Year in Review'],
    facts: ['Runs locally', 'Usage totals only, no code or prompts'],
    source: 'View source',
    board: 'Leaderboard',
    sampleLink: 'See a sample report',
    sampleTitle: 'Sample',
    sampleNav: 'Demo',
    notFound: 'Report not found',
  },

  start: {
    ask: 'Ask your AI agent',
    terminal: 'Terminal',
    copy: 'Copy',
    copied: 'Copied',
    onComputer: 'Open on your computer',
    sentence: (run) => `Run ${run} for me, then open the link it prints`,
  },

  board: {
    title: 'Leaderboard',
    empty: 'Nobody is here yet',
    cost: 'At API prices',
    tokens: 'Tokens',
    streak: 'Longest streak',
    parallel: 'Peak agents',
    activeDays: 'Active days',
    lateNights: 'Past midnight',
    nights: (n) => many(n, 'night'),
  },

  legal: {
    rights: (year) => `© ${year} AI Year in Review`,
    privacy: 'Privacy Policy',
    source: 'Source Code',
  },

  privacy: {
    title: 'Privacy Policy',
    updated: 'Updated December 19, 2026',
    source: { title: 'Open source', body: 'The code for both the command and the site is public. You can check for yourself what it reads and what it uploads.', link: 'View the source on GitHub' },
    sections: [
      {
        title: 'The counting happens on your computer',
        body: ['The command only reads the usage records that AI coding tools such as Claude Code and Codex keep on this machine, and adds them up locally.'],
        list: [
          'Run in a terminal: it tells you what it is about to send and waits for your confirmation.',
          'Passing --yes: you have already agreed, so it uploads straight away.',
          'With --out <file>: it saves the result locally and uploads nothing. Use it to see what would be sent.',
        ],
        after: ['The open-source tool ccusage, which does the counting, downloads a public list of model prices. That request sends none of your data.'],
      },
      {
        title: 'Only summary stats are uploaded',
        body: [],
        list: [
          'Tokens used per day, per tool and per model, and their estimated cost at API list prices',
          'The number of sessions in each tool',
          'How active each hour of the week was, total time in use, the length and date of your longest session, the most agents running at once, how many sub-agents ran, and how many nights you worked past midnight',
          'Your computer\'s time zone and the first and last date counted',
        ],
        after: [],
      },
      {
        title: 'Never uploaded',
        body: ['Code, prompts and replies, file names and paths, project and repository names, accounts and keys, or the details of any individual session. The command never sends them, and the server only accepts the fields listed above: an upload carrying anything else is refused whole.'],
        list: [],
        after: [],
      },
      {
        title: 'Who can see it',
        body: [
          'Your report is kept on our server and is uploaded over HTTPS. Anyone with its link can open it; the link is random and hard to guess.',
          'The leaderboard is opt-in. Once you join, the name you typed and your report are public; you can leave at any time.',
          'We do not sell this data or give it to third parties.',
        ],
        list: [],
        after: [],
      },
      {
        title: 'Deleting',
        body: [
          'After uploading, the command opens your report in a browser. Open the report again in that browser and choose "Delete report": it is removed from the server. A report you do not delete is kept indefinitely.',
          'The key that allows this is kept only in that browser. In another browser, or after clearing its data, you can no longer delete the report yourself.',
        ],
        list: [],
        after: [],
      },
      {
        title: 'Your browser and the network',
        body: [
          'The site keeps three things in your browser: your chosen language, the key for managing your own report (deleting it, joining or leaving the leaderboard, choosing your subscription plans), and the date of your last visit, which stays in your browser so you are only counted once per day.',
          "We only store aggregate counts: how many people visited each day, how many times each page was opened and each button was clicked, how many times the command was downloaded, and a rough breakdown of visitors by language, by device type (desktop or mobile) and by where they came from (a card's QR code, a direct visit, or the referring site's domain). All counts are site-wide totals, never per report. We do not record who you are, we do not store IP addresses, and no cookie identifies you (the only cookie remembers your language). We wrote the counting code ourselves, and it is in the public repository. There are no ads and no third-party analytics or trackers.",
          'The site is served through Cloudflare, which handles your IP address. We do not record it ourselves.',
        ],
        list: [],
        after: [],
      },
    ],
  },

  pk: {
    title: 'AI CODING FACE-OFF',
    me: 'Me',
    them: 'Them',
    scan: 'Scan to build yours',
    persona: (year) => `${year} PERSONA`,
  },
};
