// Pages of a PDF as one PNG contact sheet (pdf.js, no external program).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, sep } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const PDFJS = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'));
const data = (name) => join(PDFJS, name) + sep;
const GAP = 6;
const MAX_PAGES = 48;

/**
 * Renders pages `first` to `last` (all by default, 48 at most), `cols` per row.
 * `dpi` sets the resolution; `width` sets the page width in pixels instead, so that
 * small formats stay readable. `trim` removes the empty space below the content.
 */
export async function contactSheet(pdf, { dpi, width, cols = 4, first = 1, last, trim = false } = {}) {
  const task = getDocument({
    data: new Uint8Array(readFileSync(pdf)),
    verbosity: 0,
    cMapUrl: data('cmaps'),
    standardFontDataUrl: data('standard_fonts'),
    wasmUrl: data('wasm'),
    iccUrl: data('iccs'),
  });
  try {
    const doc = await task.promise;
    const pages = doc.numPages;
    if (first > pages) throw new Error(`Page ${first} does not exist: the PDF has ${pages}`);
    const end = Math.min(last ?? pages, pages, first + MAX_PAGES - 1);
    const images = [];
    for (let n = first; n <= end; n++) {
      const page = await doc.getPage(n);
      const scale = width ? width / page.getViewport({ scale: 1 }).width : dpi / 72;
      const viewport = page.getViewport({ scale });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvas: null, canvasContext: canvas.getContext('2d'), viewport }).promise;
      images.push(trim ? trimBottom(canvas) : canvas);
      page.cleanup();
    }
    return { pages, shown: images.length, png: (images.length === 1 ? images[0] : assemble(images, cols)).toBuffer('image/png') };
  } finally {
    await task.destroy();
  }
}

function trimBottom(canvas) {
  const { width, height } = canvas;
  const pixels = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer);
  const background = pixels[pixels.length - 1];
  const last = pixels.findLastIndex((p) => p !== background);
  const margin = Math.round(width / 21);
  const trimmed = createCanvas(width, Math.min(height, Math.ceil((last + 1) / width) + margin));
  trimmed.getContext('2d').drawImage(canvas, 0, 0);
  return trimmed;
}

function assemble(images, cols) {
  const [w, h] = ['width', 'height'].map((side) => Math.max(...images.map((i) => i[side])) + 2 * GAP);
  const columns = Math.min(cols, images.length);
  const sheet = createCanvas(w * columns, h * Math.ceil(images.length / columns));
  const ctx = sheet.getContext('2d');
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, sheet.width, sheet.height);
  images.forEach((image, i) => {
    ctx.drawImage(image, (i % columns) * w + (w - image.width) / 2, Math.floor(i / columns) * h + (h - image.height) / 2);
  });
  return sheet;
}
