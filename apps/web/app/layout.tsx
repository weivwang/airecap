import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { I18n } from '@/components/I18n';
import { PageViews } from '@/components/PageViews';
import { SiteFoot } from '@/components/SiteFoot';
import { SiteNav } from '@/components/SiteNav';
import { requestLocale } from '@/lib/locale';
import { messages } from '@/lib/messages';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = messages(await requestLocale());
  const image = { url: `${await siteOrigin()}/og`, ...OG_SIZE };
  return {
    title: t.site,
    description: t.description,
    openGraph: { title: t.site, description: t.description, siteName: t.site, images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
  };
}

export const viewport: Viewport = { themeColor: '#000000', colorScheme: 'dark' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await requestLocale();
  return (
    <html lang={locale === 'zh' ? 'zh-CN' : 'en'}>
      <body>
        <I18n locale={locale}>
          <PageViews />
          <SiteNav />
          {children}
          <SiteFoot year={new Date().getFullYear()} />
        </I18n>
      </body>
    </html>
  );
}
