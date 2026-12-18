import { siteImage } from '@/lib/og';

/** The link preview of the site itself. */
export function GET(): Promise<Response> {
  return siteImage(new Date().getFullYear());
}
