import { GetStarted } from '@/components/GetStarted';
import { SampleFilm } from '@/components/SampleFilm';
import { DEMO_SUBSCRIPTIONS, demoReport } from '@/lib/demo';
import { requestMessages } from '@/lib/locale';
import { reportProps } from '@/lib/report-page';
import { SOURCE_URL } from '@/lib/site';

export default async function HomePage() {
  const t = await requestMessages();
  const { insights, view, qr, start } = await reportProps(demoReport(), t);
  return (
    <main className="home">
      <SampleFilm view={view} insights={insights} qr={qr} subscriptions={DEMO_SUBSCRIPTIONS} />
      <div className="pitch">
        <h1>{t.home.title[0]}<br /><span>{t.home.title[1]}</span></h1>
        <GetStarted start={start} />
        <p className="sub">
          {t.home.facts.slice(start.phone ? 1 : 0).join(' · ')} · <a href={SOURCE_URL} target="_blank" rel="noreferrer">{t.home.source}</a>
        </p>
      </div>
    </main>
  );
}
