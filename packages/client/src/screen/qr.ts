import QRCode from 'qrcode';

/** Quiet zone in modules (DESIGN.md: 4-module quiet zone). */
export const QR_QUIET = 4;

export interface QrPath {
  /** Modules per side, without the quiet zone. */
  size: number;
  /** One SVG path of unit squares for the dark modules, in module coordinates. */
  d: string;
}

/** Built locally and synchronously; nothing is fetched. */
export function qrPath(text: string): QrPath {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  let d = '';
  for (let r = 0; r < modules.size; r++) {
    for (let c = 0; c < modules.size; c++) {
      if (modules.get(r, c)) d += `M${c} ${r}h1v1h-1z`;
    }
  }
  return { size: modules.size, d };
}
