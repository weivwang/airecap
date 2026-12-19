import type { Metadata } from 'next';
import { requestMessages } from '@/lib/locale';
import { SOURCE_URL } from '@/lib/site';

export async function generateMetadata(): Promise<Metadata> {
  const t = await requestMessages();
  return { title: `${t.privacy.title} · ${t.site}` };
}

/** What the command reads, what leaves the machine, who can see it and how to delete it. */
export default async function PrivacyPage() {
  const t = (await requestMessages()).privacy;
  return (
    <main className="prose">
      <h1>{t.title}</h1>
      <p className="when">{t.updated}</p>
      {t.sections.map((s) => (
        <section key={s.title}>
          <h2>{s.title}</h2>
          {s.body.map((line) => <p key={line}>{line}</p>)}
          {s.list.length > 0 && <ul>{s.list.map((line) => <li key={line}>{line}</li>)}</ul>}
          {s.after.map((line) => <p key={line}>{line}</p>)}
        </section>
      ))}
      <section>
        <h2>{t.source.title}</h2>
        <p>{t.source.body}</p>
        <p><a href={SOURCE_URL} target="_blank" rel="noreferrer">{t.source.link}</a></p>
      </section>
    </main>
  );
}
