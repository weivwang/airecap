import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@/lib/site';
import './globals.css';

export const metadata: Metadata = {
  title: SITE_NAME,
  description: '一条命令，把你今年在 AI 编程工具上的用量打成一张小票。',
};

export const viewport: Viewport = { themeColor: '#0d0d0f', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
