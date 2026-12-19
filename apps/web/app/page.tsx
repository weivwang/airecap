import Link from 'next/link';
import { persona } from '@insights/persona';
import { GetStarted } from '@/components/GetStarted';
import { City } from '@/components/City';
import { demoReport } from '@/lib/demo';
import { requestMessages } from '@/lib/locale';
import { reportProps } from '@/lib/report-page';

export default async function HomePage() {
  const t = await requestMessages();
  const { insights, view, qr, start } = await reportProps(demoReport(), t);
  return (
    <main className="home">
      <div className="pitch">
        <h1>{t.home.title[0]}<br /><span>{t.home.title[1]}</span></h1>
        <GetStarted start={start} />
        <p className="sub">{t.home.facts.slice(start.phone ? 1 : 0).join(' · ')}</p>
        <Link className="mine" href="/board">{t.home.board}</Link>
      </div>
      <Link href="/demo" aria-label={t.home.sampleLink}>
        <City view={view} persona={persona(insights, t.locale)} qr={qr} sample />
      </Link>
    </main>
  );
}
