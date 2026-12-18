import QRCode from 'qrcode';
import type { Qr } from '@/components/Receipt';

export function makeQr(text: string): Qr {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  return { size: modules.size, cells: Array.from(modules.data, (dark) => (dark ? '1' : '0')).join('') };
}
