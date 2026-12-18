import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { OG_SIZE } from '@/lib/og-size';
import { siteOrigin } from '@/lib/origin';
import { SITE_NAME } from '@/lib/site';
import './globals.css';

const DESCRIPTION = '把你今年在 AI 编程工具上的用量打成一张小票。';

export async function generateMetadata(): Promise<Metadata> {
  const image = { url: `${await siteOrigin()}/og`, ...OG_SIZE };
  return {
    title: SITE_NAME,
    description: DESCRIPTION,
    openGraph: { title: SITE_NAME, description: DESCRIPTION, siteName: SITE_NAME, images: [image] },
    twitter: { card: 'summary_large_image', images: [image.url] },
  };
}

export const viewport: Viewport = { themeColor: '#0d0d0f', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
