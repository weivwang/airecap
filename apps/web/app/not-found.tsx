import Link from 'next/link';
import { requestMessages } from '@/lib/locale';

export default async function NotFound() {
  const t = await requestMessages();
  return (
    <main className="home">
      <div className="pitch">
        <h1>{t.home.notFound}</h1>
        <Link className="mine" href="/">{t.footer.getMine}</Link>
      </div>
    </main>
  );
}
