/** A QR code as its dark modules: `size` rows of `size` characters, "1" = dark. */
export interface Qr {
  size: number;
  cells: string;
}

export function QrCode({ qr }: { qr: Qr }) {
  let d = '';
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) {
      if (qr.cells[y * qr.size + x] === '1') d += `M${x} ${y}h1v1h-1z`;
    }
  }
  return (
    <svg viewBox={`0 0 ${qr.size} ${qr.size}`} shapeRendering="crispEdges" aria-hidden="true">
      <path d={d} fill="#1c1b19" />
    </svg>
  );
}
