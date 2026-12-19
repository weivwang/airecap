import { BRAND_ICONS } from '@/lib/brand-icons';
import { CITY_GROUND, seeded } from '@/lib/city';
import type { Subscription } from '@/lib/subscriptions';
import { usd } from '@/lib/view';
import { CardFrame, LABEL_FONT, Stats, WINDOW_LIGHT, type CardProps } from './CardFrame';
import { useT } from './I18n';

const POLE = 250;
/** A sign hangs this far from the pole, on an arm. */
const ARM = 9;
/** The signs share this much height under the headline; a few hang large, many hang small. */
const STACK = 312;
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
  const random = seeded(view.activeDays * 7 + 3);
  const blocks = Array.from({ length: 9 }, (_, i) => ({ x: 28 + i * 50, height: 26 + Math.round(random() * 52) }));
  return (
    <CardFrame
      {...card}
      title={t.card.signs.title(count)}
      sky={
        <>
          {blocks.map((b) => (
            <g key={b.x}>
              <rect x={b.x} y={CITY_GROUND - b.height} width={42} height={b.height} fill="#14163a" />
              {[0, 1, 2].map((col) =>
                random() < 0.55 ? (
                  <rect key={col} x={b.x + 7 + col * 11} y={CITY_GROUND - b.height + 8} width={5} height={5} fill={WINDOW_LIGHT} opacity={0.6} />
                ) : null,
              )}
            </g>
          ))}
          {count > 0 && (
            <rect x={POLE - 3} y={CITY_GROUND - (steps + 0.5) * step} width={6} height={(steps + 0.5) * step} fill={STEEL} />
          )}
          {subscriptions.map((s, i) => {
            const right = i % 2 === 1;
            // The first sign hangs highest.
            const y = CITY_GROUND - (steps - Math.floor(i / 2)) * step - (right ? step / 2 : 0) + (step - signHeight) / 2 - step * 0.2;
            const icon = BRAND_ICONS[s.id];
            const logo = icon ? (LOGO + LOGO_GAP) * fontSize : 0;
            const width = logo + ems(s.name) * fontSize + padding * 2;
            const x = right ? POLE + ARM : POLE - ARM - width;
            return (
              <g key={s.id}>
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
