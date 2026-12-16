// QR codes (::: qr https://…): encoded here, without network access, and drawn as
// inline SVG in the colors of the brand, on a light tile that keeps them readable on
// any background.
import qrcode from 'qrcode-generator';

// Bytes of the text in UTF-8 (the library reads one byte per character by default).
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

/** Quiet zone around the code, in modules (4 in the standard; the tile adds to it). */
const QUIET = 2;

/** Dark modules of the code, as rows of booleans. */
export function qrMatrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  try {
    qr.make();
  } catch {
    throw new Error(`QR code: text too long (${text.length} characters, about 2,000 at most)`);
  }
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}

/** SVG of a code: one rectangle per run of dark modules on a row. */
export function qrSvg(text) {
  const rows = qrMatrix(text);
  const size = rows.length + 2 * QUIET;
  let d = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  return `<svg class="md-qr-svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d="${d}"/></svg>`;
}
