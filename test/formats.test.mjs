// Page sizes, print boxes and format errors. Needs Chrome, like any build.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expandBrand, loadBrand } from '../lib/brand.mjs';
import { buildDoc } from '../lib/doc.mjs';
import { resolvePrint } from '../lib/formats.mjs';
import { buildPrint } from '../lib/print.mjs';

const dir = mkdtempSync(join(tmpdir(), 'md-pdf-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));
mkdirSync(join(dir, 'brand'));
writeFileSync(join(dir, 'brand/brand.json'), JSON.stringify({ schema: 1, name: 'test', formats: { 'square-card': { size: [65, 65] } } }));

const FACES = '::: face front\n# Front\n:::\n\n::: face back dark\n# Back\n:::\n';
let n = 0;
function source(front, body = FACES) {
  const file = join(dir, `${++n}.md`);
  writeFileSync(file, `---\ntitle: Running header\n${front}\n---\n\n${body}`);
  return file;
}
const build = (front, body) => buildPrint(source(front, body), front.includes('brand:') ? {} : { brand: 'default' });
const mm = (pt) => (pt * 25.4) / 72;

/** Asserts a box, in mm: its size, and its distance to the edges of the page. */
async function checkBoxes(file, { page, trim = page, bleed = page, pages = 2 }, tolerance = 0.01) {
  const doc = await PDFDocument.load(readFileSync(file));
  assert.equal(doc.getPageCount(), pages);
  for (const p of doc.getPages()) {
    const media = p.getMediaBox();
    for (const [box, size] of [[media, page], [p.getTrimBox(), trim], [p.getBleedBox(), bleed]]) {
      const actual = [box.width, box.height, box.x - media.x, box.y - media.y].map(mm);
      const expected = [...size, (page[0] - size[0]) / 2, (page[1] - size[1]) / 2];
      actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < tolerance, `${actual} ≠ ${expected}`));
    }
  }
}
async function text(file) {
  const task = getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 });
  const doc = await task.promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ') + '\n';
  await task.destroy();
  return out;
}

test('business card: final and printer files', async () => {
  const [final, printer] = await build('format: business-card');
  await checkBoxes(final, { page: [85, 55] });
  await checkBoxes(printer, { page: [91, 61], trim: [85, 55] });
  assert.match(printer, /-printer\.pdf$/);
  assert.doesNotMatch(await text(final), /Running header|1 \/ 2/);
});

test('crop marks extend the page around the bleed', async () => {
  const [printer] = await build('format: flyer-a5\ncropMarks: true\noutputs: printer');
  await checkBoxes(printer, { page: [166, 228], trim: [148, 210], bleed: [154, 216] });
});

/** Color operators and spaces found in a PDF. */
async function colorModes(file) {
  const doc = await PDFDocument.load(readFileSync(file));
  const found = new Set();
  for (const [, object] of doc.context.enumerateIndirectObjects()) {
    const dict = String(object.dict ?? object);
    if (/DeviceRGB|CalRGB|ICCBased/.test(dict)) found.add('rgb');
    if (/DeviceCMYK/.test(dict)) found.add('cmyk');
    if (!(object instanceof PDFRawStream) || /\/Image|\/FontFile|\/Length1/.test(dict)) continue;
    const ops = Buffer.from(decodePDFRawStream(object).decode()).toString('latin1');
    if (/(?:^|\s)(?:[\d.]+\s+){3}rg\s/i.test(ops)) found.add('rgb');
    if (/(?:^|\s)(?:[\d.]+\s+){4}k\s/i.test(ops)) found.add('cmyk');
  }
  return [...found].sort();
}

test('CMYK applies to the printer file only, image included', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR4nGP4z8DAAMIM/4EYRgMAQ9gH+Z0mKQ0AAAAASUVORK5CYII=';
  const body = `::: face front dark\n# Front\n\n![](data:image/png;base64,${png})\n:::\n\n::: face back tint\n# Back\n:::\n`;
  const [final, printer] = await build('format: business-card\ncolorMode: cmyk', body);
  assert.deepEqual(await colorModes(final), ['rgb']);
  assert.deepEqual(await colorModes(printer), ['cmyk']);
  await checkBoxes(printer, { page: [91, 61], trim: [85, 55] });
});

test('print defaults of the brand, overridden by the frontmatter', () => {
  const brand = { dir, print: { colorMode: 'cmyk', iccProfile: 'fogra47', bleed: 5, cropMarks: true } };
  const fromBrand = resolvePrint({}, brand, dir);
  assert.deepEqual([fromBrand.bleed, fromBrand.cropMarks], [5, true]);
  assert.match(fromBrand.profile, /fogra47\.icc$/);
  assert.equal(resolvePrint({ colorMode: 'rgb' }, brand, dir).profile, null);
  assert.equal(resolvePrint({}, { dir, print: {} }, dir).profile, null);
});

test('custom size, orientation and brand format', async () => {
  const [custom] = await build('format: { size: [100, 210] }\norientation: landscape\noutputs: [final]');
  await checkBoxes(custom, { page: [210, 100] });
  const [square] = await build('brand: ./brand\nformat: square-card\noutputs: [final]');
  await checkBoxes(square, { page: [65, 65] });
});

test('without a face block, the document is a single face', async () => {
  const [final] = await build('format: business-card\noutputs: [final]', '# Alone\n');
  await checkBoxes(final, { page: [85, 55], pages: 1 });
});

test('documents: A4 by default, other sizes on request', async () => {
  // Chrome rounds document pages to the pixel: 0.2 mm is expected here.
  for (const [front, page] of [['', [210, 297]], ['format: a5', [148, 210]], ['format: letter\norientation: landscape', [279.4, 215.9]]]) {
    const [pdf] = await buildDoc(source(front, '## One\n\nText.\n'), { brand: 'default' });
    await checkBoxes(pdf, { page }, 0.2);
  }
});

test('overflowing content is reported', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  await build('format: business-card\noutputs: [final]', `::: face front\n${'A paragraph that takes room.\n\n'.repeat(20)}:::\n`);
  assert.match(warn.mock.calls.map((c) => c.arguments[0]).join('\n'), /Face "front": the content is [\d.]+ mm too large/);
});

test('a band pushed past the face is reported; a band in its place is not', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const face = (lines) => `:::: face front\n${'A line.\n\n'.repeat(lines)}::: band\nContact\n:::\n::::\n`;
  await build('format: business-card\noutputs: [final]', face(1));
  assert.equal(warn.mock.callCount(), 0);
  // Enough to push the band off the face, though each line stays between the margins.
  await build('format: business-card\noutputs: [final]', face(8));
  assert.match(warn.mock.calls.map((c) => c.arguments[0]).join('\n'), /Face "front": the content is [\d.]+ mm too large/);
});

test('mistakes give a clear error', async () => {
  await assert.rejects(build(''), /Missing "format"/);
  await assert.rejects(build('format: poster'), /Unknown format: poster \(available: a4, /);
  await assert.rejects(build('format: { size: [100] }'), /Invalid format size/);
  await assert.rejects(build('format: business-card\nbleed: 3mm'), /Invalid bleed/);
  await assert.rejects(build('format: business-card\ncolorMode: pantone'), /Invalid colorMode: pantone/);
  await assert.rejects(build('format: business-card\ncolorMode: cmyk\niccProfile: nope'), /Unknown iccProfile: nope \(available: fogra39, fogra47, gracol;/);
  await assert.rejects(build('format: business-card\noutputs: [web]'), /Invalid outputs: web/);
  await assert.rejects(build('format: business-card', `Stray text\n\n${FACES}`), /Content outside a ::: face block: "Stray text"/);
  await assert.rejects(buildDoc(source('format: business-card'), { brand: 'default' }), /build this file with "print"/);
});

test('brand variables accept a fallback value', (t) => {
  t.mock.method(console, 'warn', () => {});
  const brand = { ...loadBrand({ ref: 'default' }), identity: { person: 'Ada' } };
  assert.equal(expandBrand('{{person|Jane}} {{company|Example Ltd}}\n- {{email}}\n- {{email|a@b.c}}\n`{{person|x}}`', brand), 'Ada Example Ltd\n- a@b.c\n`{{person|x}}`');
});
