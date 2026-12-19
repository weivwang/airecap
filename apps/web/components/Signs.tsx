import { BRAND_ICONS } from '@/lib/brand-icons';
import { CITY_GROUND } from '@/lib/city';
import type { Subscription } from '@/lib/subscriptions';
import { usd } from '@/lib/view';
import { build } from './build';
import { CardFrame, LABEL_FONT, Stats, type CardProps } from './CardFrame';
import { skyline } from './Skyline';
import { useT } from './I18n';

const POLE = 250;
/** A sign hangs this far from the pole, on an arm. */
const ARM = 9;
/** The signs share this much height under the headline; a few hang large, many hang small. */
const STACK = 288;
/** From one sign down to the next on the same side, at most; the right side hangs half a step higher. */
const MAX_STEP = 62;
/** The widest sign still clears the card's margin. */
const MAX_SIGN = 204;
const STEEL = '#2f3270';
const SIGN_TEXT = '#f4f1ea';
/** The logo, and the space between it and the name, in ems of the name. */
const LOGO = 1.3;
const LOGO_GAP = 0.42;

/** Roughly how wide `name` sets, in ems: a Chinese character is a full square, a Latin letter about three fifths. */
const ems = (name: string) => [...name].reduce((w, c) => w + (c === ' ' ? 0.3 : c.charCodeAt(0) > 0x2e7f ? 1 : 0.6), 0);

/** The AI subscriptions someone pays for, as lit signs hanging off a pole on a night street. */
export function Signs({ subscriptions, ...card }: CardProps & { subscriptions: Subscription[] }) {
  const t = useT();
  const { view } = card;
  const count = subscriptions.length;
  const steps = Math.ceil(count / 2);
  const step = Math.min(MAX_STEP, STACK / (steps + 0.5));
  const padding = step * 0.32;
  const fontSize = Math.min(step * 0.4, (MAX_SIGN - padding * 2) / (LOGO + LOGO_GAP + Math.max(1, ...subscriptions.map((s) => ems(s.name)))));
  const signHeight = fontSize * 1.85;
  // Leave the curb clear even when there is only one sign.
  const base = CITY_GROUND - 28;
  const top = base - (steps + 0.5) * step;
  return (
    <CardFrame
      {...card}
      title={t.card.signs.title(count)}
      sky={
        <>
          <g transform="translate(0 385) scale(1 1.5)" opacity=".74">{skyline()}</g>
          <path d="M0 522H500V535H0Z" fill="#0a0b1e" />
          <path d="M0 522H500" stroke="#555083" strokeWidth={2} />
          {count > 0 && (
            <g {...build('grow')}>
              <rect x={POLE - 4} y={top} width={8} height={524 - top} fill={STEEL} />
              <path d={`M248 ${top}V522`} stroke="#7370a6" strokeWidth={1.5} />
              <rect x={238} y={516} width={24} height={9} rx={2} fill="#444780" />
              <circle cx={POLE} cy={top} r={14} fill="#ffcf80" opacity={0.12} />
              <circle cx={POLE} cy={top} r={6} fill="#ffe9b3" />
            </g>
          )}
          {subscriptions.map((s, i) => {
            const right = i % 2 === 1;
            // The first sign hangs highest.
            const y = base - (steps - Math.floor(i / 2)) * step - (right ? step / 2 : 0) + (step - signHeight) / 2 - step * 0.2;
            const icon = BRAND_ICONS[s.id];
            const logo = icon ? (LOGO + LOGO_GAP) * fontSize : 0;
            const width = logo + ems(s.name) * fontSize + padding * 2;
            const x = right ? POLE + ARM : POLE - ARM - width;
            return (
              <g key={s.id} {...build('pop', 450 + i * 140)}>
                <line x1={POLE} y1={y + signHeight / 2} x2={right ? x : x + width} y2={y + signHeight / 2} stroke={STEEL} strokeWidth={2} />
                {/* A wide faint outline stands in for the glow: a blur filter does not survive the image export. */}
                <rect x={x} y={y} width={width} height={signHeight} rx={signHeight * 0.26} fill="none" stroke={s.color} strokeWidth={fontSize * 0.4} opacity={0.2} />
                <rect x={x} y={y} width={width} height={signHeight} rx={signHeight * 0.22} fill="#0b0c22" stroke={s.color} strokeWidth={1.6} />
                {icon && (
                  <svg
                    x={x + padding}
                    y={y + (signHeight - LOGO * fontSize) / 2}
                    width={LOGO * fontSize}
                    height={LOGO * fontSize}
                    viewBox="0 0 24 24"
                    fill={icon.inherits ? SIGN_TEXT : undefined}
                    fillRule={icon.evenodd ? 'evenodd' : undefined}
                    dangerouslySetInnerHTML={{ __html: icon.body }}
                  />
                )}
                <text
                  x={x + padding + logo}
                  y={y + signHeight / 2 + fontSize * 0.36}
                  fontFamily={LABEL_FONT}
                  fontSize={fontSize}
                  fontWeight={700}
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
