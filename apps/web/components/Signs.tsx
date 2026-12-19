import { BRAND_ICONS } from '@/lib/brand-icons';
import type { Subscription } from '@/lib/subscriptions';
import { usd } from '@/lib/view';
import { build } from './build';
import { CardFrame, LABEL_FONT, Stats, type CardProps } from './CardFrame';
import { skyline } from './Skyline';
import { useT } from './I18n';

const POLE = 250;
/** A sign hangs this far from the pole, on an arm. */
const ARM = 10;
/** The lamp at the top of the pole sits just under the headline; the signs hang below it. */
const TOP = 218;
/** The signs share this much height; a few hang large, many hang small. */
const STACK = 272;
/** From one sign down to the next on the same side, at most; the right side hangs half a step lower. */
const MAX_STEP = 76;
/** The widest sign still clears the card's margin. */
const MAX_SIGN = 204;
const STEEL = '#3a3d7c';
const SIGN_TEXT = '#f5f5f7';
/** The system face, as Apple sets product names: semibold, drawn a little tight. */
const TRACKING = -0.012;
/** A sign's height as a share of the step down to the next one, and the name's size as a share of the sign. */
const SIGN = 0.74;
const NAME = 0.46;
/** The space inside each end of a sign, in ems of the name. */
const PADDING = 0.88;
/** The logo, and the space between it and the name, in ems of the name. */
const LOGO = 1.25;
const LOGO_GAP = 0.44;

/** Roughly how wide `name` sets, in ems: a Chinese character is a full square, a Latin letter about three fifths. */
const ems = (name: string) => [...name].reduce((w, c) => w + (c === ' ' ? 0.3 : c.charCodeAt(0) > 0x2e7f ? 1 : 0.6), 0);

/** The AI subscriptions someone pays for, as lit signs on a street pole: one size, left and right in turn, from the lamp down. */
export function Signs({ subscriptions, ...card }: CardProps & { subscriptions: Subscription[] }) {
  const t = useT();
  const { view } = card;
  const count = subscriptions.length;
  const steps = Math.ceil(count / 2);
  const longest = LOGO + LOGO_GAP + Math.max(1, ...subscriptions.map((s) => ems(s.name)));
  // The name is as large as the room allows, both down the pole and across to the card's margin;
  // the sign is cut to the name, so a long name never leaves a tall, empty sign.
  const room = Math.min(MAX_STEP, STACK / (steps + 0.5));
  const fontSize = Math.min(room * SIGN * NAME, MAX_SIGN / (longest + PADDING * 2));
  const signHeight = fontSize / NAME;
  const step = signHeight / SIGN;
  const padding = fontSize * PADDING;
  // Every sign is as wide as the longest name needs, so the two sides line up.
  const width = longest * fontSize + padding * 2;
  return (
    <CardFrame
      {...card}
      title={t.card.signs.title(count)}
      sky={
        <>
          <defs>
            <linearGradient id="sign" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#20224f" />
              <stop offset="1" stopColor="#0f1030" />
            </linearGradient>
          </defs>
          <g transform="translate(0 385) scale(1 1.5)" opacity=".74">{skyline()}</g>
          <path d="M0 522H500V535H0Z" fill="#0a0b1e" />
          <path d="M0 522H500" stroke="#555083" strokeWidth={2} />
          {count > 0 && (
            <g {...build('grow')}>
              <rect x={POLE - 3.5} y={TOP} width={7} height={524 - TOP} rx={2} fill={STEEL} />
              <path d={`M${POLE - 1.5} ${TOP + 4}V522`} stroke="#8b88c4" strokeWidth={1.2} opacity={0.7} />
              <rect x={POLE - 13} y={515} width={26} height={9} rx={2.5} fill="#4a4d8c" />
              {/* Rings stand in for the lamp's glow: a blur filter does not survive the image export. */}
              <circle cx={POLE} cy={TOP} r={26} fill="#ffcf80" opacity={0.06} />
              <circle cx={POLE} cy={TOP} r={15} fill="#ffcf80" opacity={0.13} />
              <circle cx={POLE} cy={TOP} r={6.5} fill="#ffe9b3" />
            </g>
          )}
          {subscriptions.map((s, i) => {
            const right = i % 2 === 1;
            // The first sign hangs highest, right under the lamp.
            const y = TOP + 22 + Math.floor(i / 2) * step + (right ? step / 2 : 0);
            const middle = y + signHeight / 2;
            const icon = BRAND_ICONS[s.id];
            const x = right ? POLE + ARM : POLE - ARM - width;
            return (
              <g key={s.id} {...build('pop', 450 + i * 140)}>
                <line x1={POLE} y1={middle} x2={right ? x : x + width} y2={middle} stroke={STEEL} strokeWidth={2.4} />
                <circle cx={POLE} cy={middle} r={2.6} fill="#8b88c4" />
                {/* A wide faint outline stands in for the sign's glow. */}
                <rect x={x} y={y} width={width} height={signHeight} rx={signHeight / 2} fill="none" stroke={s.color} strokeWidth={fontSize * 0.36} opacity={0.14} />
                <rect x={x} y={y} width={width} height={signHeight} rx={signHeight / 2} fill="url(#sign)" stroke={s.color} strokeOpacity={0.8} strokeWidth={1.3} />
                {icon && (
                  <svg
                    x={x + padding}
                    y={middle - (LOGO * fontSize) / 2}
                    width={LOGO * fontSize}
                    height={LOGO * fontSize}
                    viewBox="0 0 24 24"
                    fill={icon.inherits ? SIGN_TEXT : undefined}
                    fillRule={icon.evenodd ? 'evenodd' : undefined}
                    dangerouslySetInnerHTML={{ __html: icon.body }}
                  />
                )}
                <text
                  x={x + padding + (LOGO + LOGO_GAP) * fontSize}
                  y={middle + fontSize * 0.35}
                  fontFamily={LABEL_FONT}
                  fontSize={fontSize}
                  fontWeight={600}
                  letterSpacing={fontSize * TRACKING}
                  fill={SIGN_TEXT}
                >
                  {s.name}
                </text>
              </g>
            );
          })}
        </>
      }
    >
      <Stats
        items={[
          view.unit === 'usd' ? [usd(view.cost), t.card.signs.worth] : [view.tokensCount, t.tokenWord],
          t.card.signs.active(view.activeDays),
        ]}
      />
    </CardFrame>
  );
}
