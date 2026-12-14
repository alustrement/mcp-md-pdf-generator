// Markdown → print piece (business card, flyer…): one ::: face block = one page, with
// no header, footer or contents. The same layout is printed for each output:
//   final    trimmed size, for screens and email
//   printer  with bleed and, optionally, crop marks and CMYK colors; TrimBox and
//            BleedBox are set
// Chrome rounds page sizes to the pixel (up to 0.2 mm off), so pages are printed
// slightly too large, then cut to the exact size in the PDF.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { ROOT, expandBrand, fontFaces, loadBrand, outputLang, tokens } from './brand.mjs';
import { launch } from './browser.mjs';
import { toCmyk } from './cmyk.mjs';
import { resolveFormat, resolvePrint } from './formats.mjs';
import { readSource } from './frontmatter.mjs';
import { lookCss } from './look.mjs';
import { createMd, esc } from './markdown.mjs';
import { renderMermaid } from './mermaid.mjs';

const SPARE = 1; // mm printed beyond the page, then cut off
const MARK = { gap: 1, length: 5 }; // crop marks, in mm, outside the bleed
const DOC_TEXT = 10.5; // pt, body size of themes/doc.css, which the faces scale
const BACKGROUNDS = ['light', 'tint', 'dark'];

/** Splits the document into faces; without any ::: face block, it is a single one. */
function parseFaces(md, src) {
  const env = {};
  const toks = md.parse(src, env);
  if (!toks.some((t) => t.type === 'container_face_open')) {
    return [{ name: 'front', background: 'light', html: md.renderer.render(toks, md.options, env) }];
  }
  const faces = [];
  let start = -1;
  toks.forEach((t, i) => {
    if (t.type === 'container_face_open') {
      if (start !== -1) throw new Error('A ::: face block cannot contain another one (give the outer block more colons than its children)');
      start = i;
    } else if (t.type === 'container_face_close') {
      const words = toks[start].info.trim().split(/\s+/).slice(1);
      const background = words.find((w) => BACKGROUNDS.includes(w)) ?? 'light';
      const name = words.find((w) => !BACKGROUNDS.includes(w)) ?? `${faces.length + 1}`;
      faces.push({ name, background, html: md.renderer.render(toks.slice(start + 1, i), md.options, env) });
      start = -1;
    } else if (start === -1 && t.level === 0 && !(t.type === 'html_block' && /^\s*<!--[\s\S]*-->\s*$/.test(t.content))) {
      throw new Error(`Content outside a ::: face block: "${(t.content || toks[i + 1]?.content || t.type).slice(0, 60)}"`);
    }
  });
  return faces;
}

/** Crop marks: two lines per corner, aligned with the trim edges. */
function cropMarks({ width, height }, { bleed, slug }) {
  const [x1, y1] = [slug + bleed, slug + bleed];
  const [x2, y2] = [x1 + width, y1 + height];
  const [W, H] = [x2 + x1, y2 + y1];
  const { length } = MARK;
  const lines = [y1, y2].flatMap((y) => [[0, y, length, y], [W - length, y, W, y]]);
  lines.push(...[x1, x2].flatMap((x) => [[x, 0, x, length], [x, H - length, x, H]]));
  const d = lines.map(([a, b, c, e]) => `M${a} ${b}L${c} ${e}`).join('');
  return `<svg class="md-marks" viewBox="0 0 ${W} ${H}" style="width:${W}mm;height:${H}mm"><path d="${d}" stroke="#000" stroke-width="0.09" fill="none"/></svg>`;
}

/** Exact page boxes, measured from the top left corner of the printed page. */
async function setBoxes(pdf, { width, height }, { bleed, slug }) {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  const pt = (mm) => (mm * 72) / 25.4;
  for (const page of doc.getPages()) {
    const top = page.getHeight();
    const box = (inset) => {
      const [w, h] = [width + 2 * (slug + bleed - inset), height + 2 * (slug + bleed - inset)];
      return [pt(inset), top - pt(inset + h), pt(w), pt(h)];
    };
    page.setMediaBox(...box(0));
    page.setCropBox(...box(0));
    page.setBleedBox(...box(slug));
    page.setTrimBox(...box(slug + bleed));
  }
  return doc.save();
}

export async function buildPrint(input, { out, brand: ref } = {}) {
  const file = resolve(input);
  const baseDir = dirname(file);
  const { data, content } = readSource(file);
  const brand = loadBrand({ ref, data, docDir: baseDir });
  const format = resolveFormat(data, brand);
  const print = resolvePrint(data, brand, baseDir);
  const cmyk = print.profile && print.outputs.includes('printer');
  const lang = outputLang(data, brand);
  const md = createMd(lang, baseDir, brand.look);
  const base = (out ? resolve(out) : file).replace(/\.(md|markdown|pdf)$/i, '');
  const css = [
    fontFaces(brand),
    tokens(brand),
    ...['doc', 'print'].map((name) => readFileSync(join(ROOT, `themes/${name}.css`), 'utf8')),
    lookCss(brand.look, 'print'),
    brand.css.doc,
    brand.css.print,
  ].join('\n');

  const browser = await launch();
  try {
    const faces = parseFaces(md, await renderMermaid(expandBrand(content, brand, lang), browser, brand));
    const render = (sheet) => {
      const total = 2 * (sheet.bleed + sheet.slug);
      const vars = {
        'trim-w': `${format.width}mm`,
        'trim-h': `${format.height}mm`,
        bleed: `${sheet.bleed}mm`,
        slug: `${sheet.slug}mm`,
        margin: `${format.margin}mm`,
        safe: `${format.safe}mm`,
        zoom: format.text / DOC_TEXT,
        // Without marks around it, the background also covers the part that is cut off.
        spare: sheet.slug ? '0mm' : `${SPARE}mm`,
      };
      const [w, h] = [format.width + total + SPARE, format.height + total + SPARE];
      return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${esc(data.title ?? format.name)}</title>
<style>${css}
@page { size: ${w}mm ${h}mm; margin: 0; }
.md-sheet { width: ${w}mm; height: ${h}mm; }
:root { ${Object.entries(vars).map(([k, v]) => `--${k}: ${v};`).join(' ')} }
</style>
</head>
<body class="print format-${format.name}">
${faces
  .map(
    (f) => `<section class="md-sheet"><div class="md-face md-face-${f.background}" data-face="${esc(f.name)}">
<div class="md-decor"></div>
<div class="md-area"><main class="md-content">
${f.html}
</main></div></div>${sheet.slug ? cropMarks(format, sheet) : ''}</section>`
  )
  .join('\n')}
</body>
</html>`;
    };

    const page = await browser.newPage();
    const written = [];
    let checked = false;
    for (const output of print.outputs) {
      const printer = output === 'printer';
      const sheet = { bleed: printer ? print.bleed : 0, slug: printer && print.cropMarks ? MARK.gap + MARK.length : 0 };
      await page.setContent(render(sheet), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      if (!checked) {
        for (const { name, mm } of await page.evaluate(overflows)) {
          console.warn(`⚠ Face "${name}": the content is ${mm} mm too large and may be cut off`);
        }
        checked = true;
      }
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
      const path = `${base}${printer ? '-printer' : ''}.pdf`;
      const exact = await setBoxes(pdf, format, sheet);
      writeFileSync(path, printer && cmyk ? await toCmyk(exact, print.profile) : exact);
      written.push(path);
    }
    return written;
  } finally {
    await browser.close();
  }
}

/** Runs in the page: faces whose content does not fit between the margins. */
function overflows() {
  return [...document.querySelectorAll('.md-face')].flatMap((face) => {
    const area = face.querySelector('.md-area').getBoundingClientRect();
    // A band runs into the margins and the bleed: what it holds must stay on the trimmed
    // page, and the band itself on the face (Chrome leaves out a band pushed past it).
    const trim = face.querySelector('.md-decor').getBoundingClientRect();
    const edge = face.getBoundingClientRect();
    let over = 0;
    for (const el of face.querySelectorAll('.md-content *')) {
      if (el.matches('.md-band')) over = Math.max(over, el.getBoundingClientRect().bottom - edge.bottom);
      if (el.matches('.md-band') || el.closest('svg')) continue;
      const limit = el.closest('.md-band') ? trim : area;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) over = Math.max(over, r.bottom - limit.bottom, r.right - limit.right);
    }
    const mm = Math.round((over * 254) / 96) / 10;
    return mm > 0.3 ? [{ name: face.dataset.face, mm }] : [];
  });
}
