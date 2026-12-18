import type { Insights } from './derive.ts';
import { pct, toolName, usd, zhBig } from './format.ts';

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
  /** What the person actually paid over the year in USD, when they said. */
  paid: number | null;
}

interface Kind {
  id: string;
  title: string;
  /** How strongly the facts fit, 0..1. */
  fit(f: Facts): number;
  line(f: Facts): string;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

const KINDS: Kind[] = [
  {
    id: 'wool',
    title: '羊毛战神',
    // 10x back is where it starts to count; 100x is the ceiling.
    fit: ({ insights, paid }) => (paid ? clamp(Math.log10(insights.totalCost / paid) / 2) : 0),
    line: ({ insights, paid }) =>
      `花 ${usd(paid ?? 0)} 用出 ${usd(insights.totalCost)}，厂商看了想连夜改价。`,
  },
  {
    id: 'foreman',
    title: '甩手掌柜',
    // Two at once is ordinary; nine is a crew.
    fit: ({ insights }) => clamp(((insights.rhythm?.peakParallel?.sessions ?? 1) - 1) / 8),
    line: ({ insights }) =>
      `最多同时指挥 ${insights.rhythm?.peakParallel?.sessions ?? 0} 个 Agent 干活，自己主要负责审批。`,
  },
  {
    id: 'nightowl',
    title: '凌晨守夜人',
    // A quarter of all responses landing before 6 a.m. is as nocturnal as it gets.
    fit: ({ insights }) => clamp((insights.rhythm?.nightShare ?? 0) / 0.25),
    line: ({ insights }) =>
      `${insights.rhythm?.lateNights ?? 0} 个凌晨还在开工，别人已经睡了，你和 AI 正对齐北美时区。`,
  },
  {
    id: 'balancer',
    title: '模型海王',
    fit: ({ insights }) =>
      insights.tools.length < 2 ? 0 : clamp((1 - (insights.tools[0]?.share ?? 1)) / 0.45),
    line: ({ insights }) => {
      const [a, b] = insights.tools;
      return `${toolName(a!.tool)} 和 ${toolName(b!.tool)} 换着用，大人不做选择，谁聪明跟谁走。`;
    },
  },
  {
    id: 'loyal',
    title: '纯爱战士',
    fit: ({ insights }) => clamp(((insights.tools[0]?.share ?? 0) - 0.8) / 0.2),
    line: ({ insights }) => {
      const top = insights.tools[0]!;
      return `全年 ${pct(top.share)} 都给了 ${toolName(top.tool)}，别家发布会一眼没看。`;
    },
  },
  {
    id: 'weekend',
    title: '周末开工王',
    // Two days in seven is the even share; it only counts well above that.
    fit: ({ insights }) => clamp(((insights.rhythm?.weekendShare ?? 0) - 0.3) / 0.2),
    line: ({ insights }) =>
      `周末用量占 ${pct(insights.rhythm?.weekendShare ?? 0)}，工作日写公司的代码，周末才轮到自己的项目。`,
  },
  {
    id: 'streak',
    title: '赛博全勤',
    fit: ({ insights }) => clamp((insights.streak?.days ?? 0) / 120),
    line: ({ insights }) =>
      `连续 ${insights.streak?.days ?? 0} 天没断过，每天不找 AI 聊两句浑身难受。`,
  },
];

/** Below this many tokens in a year, the person mostly wrote the code themselves. */
const LIGHT_USE = 1e8;

/** When no kind fits: by how much they used, since nothing else stands out. */
const FALLBACKS: Kind[] = [
  {
    id: 'handmade',
    title: '手搓党',
    fit: ({ insights }) => (insights.totalTokens < LIGHT_USE ? 1 : 0),
    line: ({ insights }) => {
      const t = zhBig(insights.totalTokens);
      return `全年只用了 ${t.value} ${t.unit} token，剩下的代码全靠手搓，碳基程序员最后的尊严。`;
    },
  },
  {
    id: 'steady',
    title: '稳定输出',
    fit: () => 1,
    line: ({ insights }) => {
      const t = zhBig(insights.totalTokens);
      return `${insights.activeDays} 天烧掉 ${t.value} ${t.unit} token，没有花活，就是天天带着 AI 老老实实干活。`;
    },
  },
];

/** A kind has to fit at least this well to be the persona or to be listed beside it. */
const MIN_FIT = 0.5;

export function persona(insights: Insights, paid: number | null): Persona {
  const facts: Facts = { insights, paid };
  const ranked = KINDS.map((kind) => ({ kind, fit: kind.fit(facts) }))
    .filter((k) => k.fit >= MIN_FIT)
    .sort((a, b) => b.fit - a.fit);
  const top = ranked[0]?.kind ?? FALLBACKS.find((kind) => kind.fit(facts) > 0)!;
  return {
    id: top.id,
    title: top.title,
    line: top.line(facts),
    alsoFits: ranked.slice(1, 3).map((k) => k.kind.title),
  };
}
