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

const STAMP_INK = '#c8281e';
const STAMP_FONT = '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif';

/** The red stamp is drawn for four characters; a longer title shrinks to fit the same frame. */
export function Stamp({ caption, title }: { caption: string; title: string }) {
  const size = Math.min(41, Math.floor(172 / [...title].length) - 3);
  return (
    <svg className="stamp" viewBox="0 0 220 104" role="img" aria-label={title}>
      <defs>
        <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="7" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -6 4.5" result="m" />
          <feComposite in="SourceGraphic" in2="m" operator="in" />
        </filter>
      </defs>
      {/* Colour and font are attributes, not CSS: the image export drops CSS rules on SVG text. */}
      <g filter="url(#ink)" stroke={STAMP_INK} fontFamily={STAMP_FONT} fontWeight="900">
        <rect x="4" y="4" width="212" height="96" rx="9" fill="none" strokeWidth="6" />
        <rect x="13" y="13" width="194" height="78" rx="4" fill="none" strokeWidth="1.5" />
        <text x="110" y="35" textAnchor="middle" fontSize="13" letterSpacing="5" strokeWidth=".3" fill={STAMP_INK}>{caption}</text>
        <text x="110" y={64 + size * 0.36} textAnchor="middle" fontSize={size} letterSpacing="3" strokeWidth="1" fill={STAMP_INK}>{title}</text>
      </g>
    </svg>
  );
}
