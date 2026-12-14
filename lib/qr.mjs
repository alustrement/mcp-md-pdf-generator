// QR codes (::: qr https://…): encoded here, without network access, and drawn as
// inline SVG in the colors of the brand, on a light tile that keeps them readable on
// any background. A logo in the middle raises the error correction to its highest
// level (30 % of the code can be lost), and the modules under it are left out.
import qrcode from 'qrcode-generator';
import { iconPaths } from './icons.mjs';

// Bytes of the text in UTF-8 (the library reads one byte per character by default).
qrcode.stringToBytes = (s) => [...new TextEncoder().encode(s)];

/** Quiet zone around the code, in modules (4 in the standard; the tile adds to it). */
const QUIET = 2;
/** Share of the code covered by a logo, well below what level H can lose. */
const LOGO = 0.22;

/** Dark modules of the code, as rows of booleans. */
export function qrMatrix(text, ecc = 'M') {
  const qr = qrcode(0, ecc);
  qr.addData(text, 'Byte');
  try {
    qr.make();
  } catch {
    throw new Error(`QR code: text too long (${text.length} characters, about 2,000 at most)`);
  }
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
}

/**
 * SVG of a code. `icon`: path data of a Material Symbol drawn in the middle; `logo`:
 * true when an image will be laid over the middle (its place is left empty).
 * Returns the SVG and the share of its width that the logo takes.
 */
export function qrSvg(text, { icon, logo = false } = {}) {
  const withLogo = logo || !!icon;
  const rows = qrMatrix(text, withLogo ? 'H' : 'M');
  const n = rows.length;
  const size = n + 2 * QUIET;
  // Odd number of modules, centered on the middle module.
  const hole = withLogo ? Math.round((n * LOGO) / 2) * 2 + 1 : 0;
  const from = (n - hole) / 2;
  const inHole = (x, y) => hole && x >= from && x < from + hole && y >= from && y < from + hole;

  // One rectangle per run of dark modules on a row.
  let d = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < n; x++) {
      if (!row[x] || inHole(x, y)) continue;
      let w = 1;
      while (x + w < n && row[x + w] && !inHole(x + w, y)) w++;
      d += `M${x + QUIET} ${y + QUIET}h${w}v1h-${w}z`;
      x += w - 1;
    }
  });
  const pad = 0.6;
  const mark = icon
    ? `<svg x="${from + QUIET + pad}" y="${from + QUIET + pad}" width="${hole - 2 * pad}" height="${hole - 2 * pad}" viewBox="0 -960 960 960">${icon}</svg>`
    : '';
  const svg = `<svg class="md-qr-svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d="${d}"/>${mark}</svg>`;
  return { svg, logoShare: withLogo ? (hole - 2 * pad) / size : 0 };
}

/** Material Symbol of a logo written `:name:`, or undefined for an image. */
export const qrIcon = (logo, style) => {
  const name = logo?.match(/^:([a-z0-9_]+(?:-fill)?):$/)?.[1];
  if (!name) return undefined;
  const paths = iconPaths(name, style);
  if (!paths) throw new Error(`QR code: unknown pictogram ${logo} (any name of Material Symbols, such as :calendar_month:)`);
  return paths;
};
