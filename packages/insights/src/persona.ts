import type { Insights } from './derive.ts';
import { enBig, pct, toolName, zhBig } from './format.ts';
import { DEFAULT_LOCALE, type Locale } from './locale.ts';

/**
 * The offline persona: picked by rules, written from templates. The hosted report replaces the
 * title and line with model-written copy (fed the same facts plus a curated list of current
 * memes); this is what shows when that call is unavailable, and what decides the persona's kind.
 */
export interface Persona {
  id: string;
  title: string;
  line: string;
  /** Titles of the other kinds that also fit, strongest first, at most two. */
  alsoFits: string[];
}

interface Facts {
  insights: Insights;
}

interface Kind {
  id: string;
  title: Record<Locale, string>;
  /** How strongly the facts fit, 0..1. */
  fit(f: Facts): number;
  line: Record<Locale, (f: Facts) => string>;
}

/** A token count as each language says it: `3 亿 token`, `300M tokens`. */
const zhTokens = (n: number) => {
  const t = zhBig(n);
  return `${t.value} ${t.unit} token`;
};
/** English plural: `1 day`, `2 days`. */
const many = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const enTokens = (n: number) => {
  const t = enBig(n);
  return `${t.value}${t.unit} tokens`;
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));

const KINDS: Kind[] = [
  {
    id: 'foreman',
    title: { zh: '甩手掌柜', en: 'Hands-off Boss' },
    // Two at once is ordinary; nine is a crew.
    fit: ({ insights }) => clamp(((insights.rhythm?.peakParallel?.sessions ?? 1) - 1) / 8),
    line: {
      zh: ({ insights }) => `最多同时指挥 ${insights.rhythm?.peakParallel?.sessions ?? 0} 个 Agent 干活，自己主要负责审批。`,
      en: ({ insights }) => `Ran up to ${many(insights.rhythm?.peakParallel?.sessions ?? 0, 'agent')} at once and mostly just approved things.`,
    },
  },
  {
    id: 'nightowl',
    title: { zh: '凌晨守夜人', en: 'Night Watch' },
    // A quarter of all responses landing before 6 a.m. is as nocturnal as it gets.
    fit: ({ insights }) => clamp((insights.rhythm?.nightShare ?? 0) / 0.25),
    line: {
      zh: ({ insights }) => `${insights.rhythm?.lateNights ?? 0} 个凌晨还在开工，别人已经睡了，你和 AI 正对齐北美时区。`,
      en: ({ insights }) => `Still working past midnight on ${many(insights.rhythm?.lateNights ?? 0, 'night')}. Everyone else was asleep; you and AI kept another time zone.`,
    },
  },
  {
    id: 'balancer',
    title: { zh: '模型海王', en: 'Model Player' },
    fit: ({ insights }) =>
      insights.tools.length < 2 ? 0 : clamp((1 - (insights.tools[0]?.share ?? 1)) / 0.45),
    line: {
      zh: ({ insights: { tools: [a, b] } }) => `${toolName(a!.tool)} 和 ${toolName(b!.tool)} 换着用，大人不做选择，谁聪明跟谁走。`,
      en: ({ insights: { tools: [a, b] } }) => `Back and forth between ${toolName(a!.tool)} and ${toolName(b!.tool)}. Why choose? Whichever is smarter today wins.`,
    },
  },
  {
    id: 'loyal',
    title: { zh: '纯爱战士', en: 'One True Love' },
    fit: ({ insights }) => clamp(((insights.tools[0]?.share ?? 0) - 0.8) / 0.2),
    line: {
      zh: ({ insights: { tools: [top] } }) => `全年 ${pct(top!.share)} 都给了 ${toolName(top!.tool)}，别家发布会一眼没看。`,
      en: ({ insights: { tools: [top] } }) => `${pct(top!.share)} of the year went to ${toolName(top!.tool)}. Never even watched the other launches.`,
    },
  },
  {
    id: 'weekend',
    title: { zh: '周末开工王', en: 'Weekend Warrior' },
    // Two days in seven is the even share; it only counts well above that.
    fit: ({ insights }) => clamp(((insights.rhythm?.weekendShare ?? 0) - 0.3) / 0.2),
    line: {
      zh: ({ insights }) => `周末用量占 ${pct(insights.rhythm?.weekendShare ?? 0)}，工作日写公司的代码，周末才轮到自己的项目。`,
      en: ({ insights }) => `${pct(insights.rhythm?.weekendShare ?? 0)} of the usage fell on weekends: the company's code on weekdays, your own projects when it is finally your turn.`,
    },
  },
  {
    id: 'streak',
    title: { zh: '赛博全勤', en: 'Perfect Attendance' },
    fit: ({ insights }) => clamp((insights.streak?.days ?? 0) / 120),
    line: {
      zh: ({ insights }) => `连续 ${insights.streak?.days ?? 0} 天没断过，每天不找 AI 聊两句浑身难受。`,
      en: ({ insights }) => `${many(insights.streak?.days ?? 0, 'day')} in a row without a break. A day without AI just feels wrong.`,
    },
  },
];

/** Below this many tokens in a year, the person mostly wrote the code themselves. */
const LIGHT_USE = 1e8;

/** When no kind fits: by how much they used, since nothing else stands out. */
const FALLBACKS: Kind[] = [
  {
    id: 'handmade',
    title: { zh: '手搓党', en: 'Hand Coder' },
    fit: ({ insights }) => (insights.totalTokens < LIGHT_USE ? 1 : 0),
    line: {
      zh: ({ insights }) => `全年只用了 ${zhTokens(insights.totalTokens)}，剩下的代码全靠手搓，碳基程序员最后的尊严。`,
      en: ({ insights }) => `Only ${enTokens(insights.totalTokens)} all year. The rest was typed by hand: the last dignity of a carbon-based programmer.`,
    },
  },
  {
    id: 'steady',
    title: { zh: '稳定输出', en: 'Steady Hand' },
    fit: () => 1,
    line: {
      zh: ({ insights }) => `${insights.activeDays} 天烧掉 ${zhTokens(insights.totalTokens)}，没有花活，就是天天带着 AI 老老实实干活。`,
      en: ({ insights }) => `${enTokens(insights.totalTokens)} over ${many(insights.activeDays, 'day')}. No tricks, just showing up with AI every day.`,
    },
  },
];

/** A kind has to fit at least this well to be the persona or to be listed beside it. */
const MIN_FIT = 0.5;

/** The title of persona `id` in `locale`; null for an id that is not a persona. */
export function personaTitle(id: string, locale: Locale = DEFAULT_LOCALE): string | null {
  return [...KINDS, ...FALLBACKS].find((kind) => kind.id === id)?.title[locale] ?? null;
}

export function persona(insights: Insights, locale: Locale = DEFAULT_LOCALE): Persona {
  const facts: Facts = { insights };
  const ranked = KINDS.map((kind) => ({ kind, fit: kind.fit(facts) }))
    .filter((k) => k.fit >= MIN_FIT)
    .sort((a, b) => b.fit - a.fit);
  const top = ranked[0]?.kind ?? FALLBACKS.find((kind) => kind.fit(facts) > 0)!;
  return {
    id: top.id,
    title: top.title[locale],
    line: top.line[locale](facts),
    alsoFits: ranked.slice(1, 3).map((k) => k.kind.title[locale]),
  };
}
