'use client';

import type { Insights } from '@insights/derive';
import { persona as pickPersona } from '@insights/persona';
import { subscriptionsOf } from '@/lib/subscriptions';
import type { ReportView } from '@/lib/view';
import { Books } from './Books';
import { City } from './City';
import { Film } from './Film';
import { useT } from './I18n';
import { Lights } from './Lights';
import { PersonaCard } from './PersonaCard';
import { Rank } from './Rank';
import { Signs } from './Signs';
import { Site } from './Site';
import type { Qr } from './Stamp';
import { Street } from './Street';
import { Totals } from './Totals';

/** Every card of the sample report, as frames of a film that leads to the report itself. */
export function SampleFilm({
  view,
  insights,
  qr,
  subscriptions,
}: {
  view: ReportView;
  insights: Insights;
  qr: Qr;
  subscriptions: string[];
}) {
  const t = useT();
  const persona = pickPersona(insights, t.locale);
  const card = { view, qr, sample: true };
  return (
    <Film href="/demo" label={t.home.sampleLink}>
      <City persona={persona} {...card} />
      <Totals {...card} />
      <Rank {...card} />
      <Lights {...card} />
      <Street {...card} />
      <Site {...card} />
      <Books {...card} />
      <Signs subscriptions={subscriptionsOf(subscriptions)} {...card} />
      <PersonaCard persona={persona} {...card} />
    </Film>
  );
}
