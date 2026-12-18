import type { UsageReport } from '@scanner/schema';
import { derive } from '@insights/derive';
import { makeQr } from './qr';
import { siteOrigin } from './origin';
import { buildView } from './view';

/** Everything the report component needs for one report. The QR code leads to the home page. */
export async function reportProps(report: UsageReport) {
  const insights = derive(report);
  return { insights, view: buildView(insights), qr: makeQr(await siteOrigin()) };
}
