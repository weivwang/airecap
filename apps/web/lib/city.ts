import type { Insights } from '@insights/derive';
import { toolName } from '@insights/format';
import { zh } from './messages/zh';
import { modelColors, OTHER_COLOR, TOOL_COLORS } from './colors';

/** The drawing is this wide, and the ground starts this far down; the card scales both. */
export const CITY_WIDTH = 500;
export const CITY_GROUND = 535;

/** Empty land left and right of the row of buildings. */
const MARGIN = 32;
/** How tall the tallest building stands: a village keeps to the ground, a city reaches for the title. */
const MAX_HEIGHT = { village: 96, town: 190, city: 290 } as const;
/** A day with any use still gets a building you can see. */
const MIN_HEIGHT = 5;
/** Below 1 so an ordinary day is not flattened by the one day that dwarfs it. */
const HEIGHT_CURVE = 0.8;
/** More buildings than this and each is thinner than its own windows. */
const MAX_LOTS = 120;
/** Fewer than this and a short year is three slabs across the whole card. */
const MIN_LOTS = 12;
const MAX_LOT_WIDTH = 34;
/** From this width up a building is drawn as a house with a pitched roof. */
const HOUSE_WIDTH = 13;
/** Models (or, when no model is known, tools) named on the card; the rest are one grey entry. */
const MAX_LEGEND = 6;
/** Active days up to which a year is a village, then a town; beyond that it is a city. */
const VILLAGE_DAYS = 14;
const TOWN_DAYS = 60;
const STARS = 64;
/** Share of windows with the light on. */
const LIT = 0.5;

export interface Building {
  x: number;
  width: number;
  height: number;
  color: string;
  house: boolean;
}

export interface CityView {
  scale: 'village' | 'town' | 'city';
  buildings: Building[];
  /** Every lit window, as one path. */
  windows: string;
  /** x, y, radius, opacity. */
  stars: [number, number, number, number][];
  /** The top of the tallest building and the day it stands for. */
  peak: { x: number; y: number; date: string } | null;
  /** What each colour is and what it came to, in the report's unit. */
  legend: { name: string; color: string; amount: number }[];
}

const round = (n: number) => Math.round(n * 10) / 10;

/** A small seeded generator: the same year always draws the same windows and stars. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The year as a skyline: time runs left to right, a building is as tall as its busiest day. */
export function buildCity(insights: Insights, others: (count: number) => string = zh.card.city.others): CityView {
  const by = insights.priced ? 'cost' : 'tokens';
  // Buildings are coloured by model; tools that never say which model they ran are coloured by tool.
  const byModel = insights.models.uses.length > 0;
  const ranked = byModel
    ? [...insights.models.uses]
        .sort((a, b) => b[by] - a[by] || a.model.localeCompare(b.model))
        .map((m) => ({ key: m.model, name: m.model, amount: m[by] }))
    : insights.tools.map((t) => ({ key: t.tool, name: toolName(t.tool), amount: t[by] }));
  const named = ranked.length > MAX_LEGEND ? ranked.slice(0, MAX_LEGEND - 1) : ranked;
  const rest = ranked.slice(named.length);
  const colors = byModel
    ? modelColors(named.map((m) => m.key))
    : named.map((t) => TOOL_COLORS[t.key] ?? OTHER_COLOR);
  const colorOf = new Map(named.map((m, i) => [m.key, colors[i]!]));
  const legend = [
    ...named.map((m, i) => ({ name: m.name, color: colors[i]!, amount: m.amount })),
    ...(rest.length
      ? [{ name: others(rest.length), color: OTHER_COLOR, amount: rest.reduce((a, m) => a + m.amount, 0) }]
      : []),
  ];
  /** What a day leaned on most: its top model, or its top tool. */
  const topOf = (day: Insights['daily'][number]): string =>
    byModel
      ? (insights.models.dayTop[day.date] ?? '')
      : (insights.tools[day.byTool.indexOf(Math.max(...day.byTool))]?.tool ?? '');

  const scale = insights.activeDays <= VILLAGE_DAYS ? 'village' : insights.activeDays <= TOWN_DAYS ? 'town' : 'city';
  const days = insights.daily;
  const random = seeded(days.length * 7919 + Math.round(insights.totalTokens % 1e9));
  const stars = Array.from({ length: STARS }, (): [number, number, number, number] => [
    round(random() * CITY_WIDTH),
    round(random() * (CITY_GROUND - 130)),
    round(0.4 + random() * 0.8),
    round(0.25 + random() * 0.6),
  ]);
  if (!days.length) return { scale, buildings: [], windows: '', stars, peak: null, legend };

  // One lot holds a few days when the year is long; the building on it stands for the busiest of them.
  const lots = Math.min(MAX_LOTS, Math.max(MIN_LOTS, insights.activeDays * 2));
  const perLot = Math.ceil(days.length / lots);
  const count = Math.ceil(days.length / perLot);
  const lotWidth = Math.min(MAX_LOT_WIDTH, (CITY_WIDTH - 2 * MARGIN) / count);
  const left = (CITY_WIDTH - count * lotWidth) / 2;
  const gap = lotWidth >= 6 ? 1.2 : 0.8;
  const tallest = Math.max(...days.map((d) => d.total));

  const buildings: Building[] = [];
  let windows = '';
  let peak: CityView['peak'] = null;
  for (let lot = 0; lot < count; lot++) {
    const top = days.slice(lot * perLot, (lot + 1) * perLot).reduce((a, b) => (b.total > a.total ? b : a));
    if (top.total <= 0) continue;
    const width = round(lotWidth - gap);
    const height = round(Math.max(MIN_HEIGHT, (top.total / tallest) ** HEIGHT_CURVE * MAX_HEIGHT[scale]));
    const x = round(left + lot * lotWidth);
    const house = lotWidth >= HOUSE_WIDTH;
    buildings.push({ x, width, height, color: colorOf.get(topOf(top)) ?? OTHER_COLOR, house });
    if (top.total === tallest && !peak) peak = { x: round(x + width / 2), y: round(CITY_GROUND - height), date: top.date };

    const columns = Math.max(1, Math.floor((width - 1.6) / 4.4));
    const pane = round(Math.min(3, (width - 1.6 - (columns - 1) * 1.4) / columns));
    const roof = house ? roofHeight(width, height) : 0;
    for (let y = CITY_GROUND - height + roof + 4; y < CITY_GROUND - 4; y += 6.5) {
      for (let c = 0; c < columns; c++) {
        if (random() < LIT) windows += `M${round(x + 0.8 + c * (pane + 1.4))} ${round(y)}h${pane}v2.2h-${pane}z`;
      }
    }
  }
  return { scale, buildings, windows, stars, peak, legend };
}

/** How much of a house's height is its pitched roof. */
export function roofHeight(width: number, height: number): number {
  return round(Math.min(width * 0.5, height * 0.4));
}
