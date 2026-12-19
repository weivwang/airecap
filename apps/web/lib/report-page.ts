import { headers } from 'next/headers';
import type { UsageReport } from '@scanner/schema';
import { derive } from '@insights/derive';
import { makeQr } from './qr';
import { siteOrigin } from './origin';
import { isPhone } from './phone';
import { command, scanned } from './site';
import type { Messages } from './messages';
import { buildView } from './view';

/** Everything the report component needs for one report. The QR code leads to the home page. */
export async function reportProps(report: UsageReport, t: Messages) {
  const insights = derive(report);
  const origin = await siteOrigin();
  return {
    insights,
    view: buildView(insights, t),
    qr: makeQr(scanned(origin)),
    start: { command: command(origin), site: origin, phone: isPhone((await headers()).get('user-agent')) },
  };
}
