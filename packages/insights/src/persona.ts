import type { Insights } from './derive.ts';
import { DEFAULT_LOCALE, type Locale } from './locale.ts';

type Text = Record<Locale, string>;

/** One end of an axis: its letter in the type code, and what it is called. */
export interface Pole {
  letter: string;
  name: string;
}

export interface Axis {
  /** Both ends, always in the same order. */
  poles: [Pole, Pole];
  /** Which end the year leans to. */
  won: 0 | 1;
  /** How far it leans: 0.5 is a coin toss, 1 is all the way. */
  lean: number;
}

/**
 * The year as a four-letter type, one letter per axis, in the manner of a personality test:
 * sixteen types, each with a name and a line. Picked by rules from the same numbers the report
 * shows, so two people with the same year get the same type.
 */
export interface Persona {
  /** The code in lower case; what the board stores. */
  id: string;
  /** Four letters, such as `NPBG`. */
  code: string;
  title: string;
  line: string;
  axes: Axis[];
  /** The type with every letter the other way. */
  nemesis: { code: string; title: string };
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** `value` on a 0..1 scale where `mid` is the tipping point: `none` and below is 0, `full` and above is 1. */
const scale = (value: number, none: number, mid: number, full: number) =>
  value >= mid ? 0.5 + 0.5 * clamp((value - mid) / (full - mid)) : 0.5 * clamp((value - none) / (mid - none));

/** The hours that count as night: ten in the evening until six. */
const NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4, 5];

interface AxisKind {
  poles: [{ letter: string; name: Text }, { letter: string; name: Text }];
  /** How far the year leans to the first pole, 0..1; from 0.5 up it is the first. */
  score(insights: Insights): number;
}

const AXES: AxisKind[] = [
  {
    poles: [
      { letter: 'N', name: { zh: '熬夜', en: 'Night' } },
      { letter: 'D', name: { zh: '白天', en: 'Day' } },
    ],
    // A fifth of all responses at night tips it; an office day leaves a few percent there.
    score: ({ rhythm }) => {
      if (!rhythm) return 0;
      let all = 0;
      let night = 0;
      for (const row of rhythm.heat) {
        row.forEach((n, hour) => {
          all += n;
          if (NIGHT_HOURS.includes(hour)) night += n;
        });
      }
      return all ? scale(night / all, 0, 0.2, 0.5) : 0;
    },
  },
  {
    poles: [
      { letter: 'L', name: { zh: '专一', en: 'Loyal' } },
      { letter: 'P', name: { zh: '花心', en: 'Player' } },
    ],
    // Three tokens in five on one model is loyal. Without model names, the tools stand in.
    score: ({ models, tools }) => {
      const known = models.uses.reduce((sum, use) => sum + use.tokens, 0);
      const share = known ? models.uses[0]!.tokens / known : (tools[0]?.share ?? 1);
      return scale(share, 0.3, 0.6, 0.9);
    },
  },
  {
    poles: [
      { letter: 'B', name: { zh: '带队', en: 'Boss' } },
      { letter: 'H', name: { zh: '单干', en: 'Hands-on' } },
    ],
    // Two or three sessions open is ordinary; four at once is handing the work out.
    score: ({ rhythm }) => scale(rhythm?.peakParallel?.sessions ?? 1, 1, 4, 8),
  },
  {
    poles: [
      { letter: 'G', name: { zh: '卷王', en: 'Grind' } },
      { letter: 'C', name: { zh: '佛系', en: 'Chill' } },
    ],
    // By order of magnitude: five billion tokens a year tips it, a hundred billion is all the way.
    score: ({ totalTokens }) => scale(Math.log10(Math.max(1, totalTokens)), 8, Math.log10(5e9), 11),
  },
];

const KINDS: Record<string, { title: Text; line: Text }> = {
  NLBG: {
    title: { zh: '通宵包工头', en: 'Graveyard Foreman' },
    line: {
      zh: '半夜带着一队 Agent 赶工，只认一个模型，烧得比谁都猛。',
      en: 'Runs a crew of agents past midnight, trusts one model, burns more than anyone.',
    },
  },
  NLBC: {
    title: { zh: '夜班派单员', en: 'Midnight Dispatcher' },
    line: {
      zh: '夜里把活派给认准的那个模型，自己转身就去睡了。',
      en: 'Hands the night’s work to one trusted model, then goes to bed.',
    },
  },
  NLHG: {
    title: { zh: '凌晨纯爱战士', en: '3 a.m. Loyalist' },
    line: {
      zh: '天不亮不收工，一年下来只跟一个模型死磕。',
      en: 'Up until dawn, all year, arguing with the same model.',
    },
  },
  NLHC: {
    title: { zh: '深夜树洞客', en: 'Midnight Pen Pal' },
    line: {
      zh: '夜深了才想起它，聊得不多，但只找它一个。',
      en: 'Checks in only late at night. Not often, always the same model.',
    },
  },
  NPBG: {
    title: { zh: '不夜城城主', en: 'Night City Mayor' },
    line: {
      zh: '半夜开着一队 Agent，谁新用谁，整座城的灯都是你点的。',
      en: 'A crew of agents at midnight, whichever model is newest. Every light in town is yours.',
    },
  },
  NPBC: {
    title: { zh: '深夜面试官', en: 'Midnight Recruiter' },
    line: {
      zh: '半夜把各家模型叫来排队干活，试完一轮就散会。',
      en: 'Lines up every model for a late-night tryout, then calls it a night.',
    },
  },
  NPHG: {
    title: { zh: '爆肝海王', en: 'Sleepless Player' },
    line: {
      zh: '通宵亲自上阵，模型换了一个又一个，额度全刷爆。',
      en: 'All-nighters, hands on the keys, jumping model to model, burning through quota.',
    },
  },
  NPHC: {
    title: { zh: '午夜试吃员', en: 'Late-night Dabbler' },
    line: {
      zh: '半夜睡不着就试试新模型，试完就走，从不留恋。',
      en: 'Can’t sleep, tries a new model, leaves. No strings attached.',
    },
  },
  DLBG: {
    title: { zh: '流水线厂长', en: 'Factory Boss' },
    line: {
      zh: '白天一队 Agent 排班开工，全厂只用一个模型，产量惊人。',
      en: 'Agents on shifts all day, one model for the whole plant, output through the roof.',
    },
  },
  DLBC: {
    title: { zh: '甩手掌柜', en: 'Hands-off Boss' },
    line: {
      zh: '活都派给信得过的那个模型，自己到点下班，从不加班。',
      en: 'Delegates everything to one trusted model and clocks out on time.',
    },
  },
  DLHG: {
    title: { zh: '纯爱卷王', en: 'Monogamous Grinder' },
    line: {
      zh: '白天亲自上阵，只认一个模型，硬是把它用到冒烟。',
      en: 'Hands-on, nine to five, one model only, run until it smokes.',
    },
  },
  DLHC: {
    title: { zh: '养生手艺人', en: 'Slow-code Artisan' },
    line: {
      zh: '不熬夜，不贪多，一个模型慢慢用，绝不铺摊子。',
      en: 'No late nights, no excess: one model, used sparingly, no sprawling setup.',
    },
  },
  DPBG: {
    title: { zh: '赛博资本家', en: 'Cyber Tycoon' },
    line: {
      zh: '白天各家模型同时开工，谁聪明用谁，烧钱不眨眼。',
      en: 'Hires every model at once, picks whichever is smartest, burns tokens without blinking.',
    },
  },
  DPBC: {
    title: { zh: '端水大师', en: 'Quota Diplomat' },
    line: {
      zh: '每家模型都派一点活，谁也不得罪，谁也没喂饱。',
      en: 'A little work for every model. Nobody offended, nobody fed.',
    },
  },
  DPHG: {
    title: { zh: '模型海王', en: 'Model Hopper' },
    line: {
      zh: '白天亲自上阵，哪家强跟哪家走，用量照样拉满。',
      en: 'Chases whichever model tops the charts. The names change; the grind never stops.',
    },
  },
  DPHC: {
    title: { zh: '尝鲜体验官', en: 'Free-trial Tourist' },
    line: {
      zh: '新模型一出就来试两下，试完就走，钱包毫发无损。',
      en: 'Tries each new model twice and leaves. Wallet untouched.',
    },
  },
};

/** Every type there is, in `locale`. */
export function personaKinds(locale: Locale = DEFAULT_LOCALE): { code: string; title: string; line: string }[] {
  return Object.entries(KINDS).map(([code, kind]) => ({ code, title: kind.title[locale], line: kind.line[locale] }));
}

/** The title of the type with code `id` (either case) in `locale`; null for anything else. */
export function personaTitle(id: string, locale: Locale = DEFAULT_LOCALE): string | null {
  const code = id.toUpperCase();
  return Object.hasOwn(KINDS, code) ? KINDS[code]!.title[locale] : null;
}

export function persona(insights: Insights, locale: Locale = DEFAULT_LOCALE): Persona {
  const axes = AXES.map((axis): Axis => {
    const score = axis.score(insights);
    const won = score >= 0.5 ? 0 : 1;
    return {
      poles: [
        { letter: axis.poles[0].letter, name: axis.poles[0].name[locale] },
        { letter: axis.poles[1].letter, name: axis.poles[1].name[locale] },
      ],
      won,
      lean: won ? 1 - score : score,
    };
  });
  const code = axes.map((axis) => axis.poles[axis.won].letter).join('');
  const opposite = axes.map((axis) => axis.poles[1 - axis.won]!.letter).join('');
  const kind = KINDS[code]!;
  return {
    id: code.toLowerCase(),
    code,
    title: kind.title[locale],
    line: kind.line[locale],
    axes,
    nemesis: { code: opposite, title: KINDS[opposite]!.title[locale] },
  };
}
