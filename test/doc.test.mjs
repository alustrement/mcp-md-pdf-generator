// Documents: A4 pages, and page settings that are refused. Needs Chrome, like any build.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { expandBrand, loadBrand } from '../lib/brand.mjs';
import { buildDoc } from '../lib/doc.mjs';

const dir = mkdtempSync(join(tmpdir(), 'md-pdf-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));

let n = 0;
function source(front, body = '## One\n\nText.\n') {
  const file = join(dir, `${++n}.md`);
  writeFileSync(file, `---\ntitle: Running header\n${front}\n---\n\n${body}`);
  return file;
}
const build = (front, body) => buildDoc(source(front, body), { brand: 'default' });

/** Size of each page in mm, and the text of the whole PDF. */
async function read(file) {
  const task = getDocument({ data: new Uint8Array(readFileSync(file)), verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  let text = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const { width, height } = page.getViewport({ scale: 1 });
    pages.push([width, height].map((pt) => Math.round((pt * 25.4) / 72)));
    text += (await page.getTextContent()).items.map((t) => t.str).join(' ') + '\n';
  }
  await task.destroy();
  return { pages, text };
}

test('documents are A4 portrait', async () => {
  for (const front of ['', 'format: a4', 'format: A4\norientation: portrait']) {
    const [pdf] = await build(front);
    const { pages, text } = await read(pdf);
    assert.deepEqual(pages, [[210, 297], [210, 297]], front);
    assert.match(text, /Running header/);
  }
});

test('any other page size is refused', async () => {
  await assert.rejects(build('format: a5'), /Documents are A4 only: remove "format" \(a5\)/);
  await assert.rejects(build('format: business-card'), /Documents are A4 only/);
  await assert.rejects(build('format: { size: [100, 210] }'), /Documents are A4 only: remove "format" \(custom\)/);
  await assert.rejects(build('orientation: landscape'), /Documents are A4 portrait only/);
});

test('brand variables accept a fallback value', (t) => {
  t.mock.method(console, 'warn', () => {});
  const brand = { ...loadBrand({ ref: 'default' }), identity: { person: 'Ada' } };
  assert.equal(expandBrand('{{person|Jane}} {{company|Example Ltd}}\n- {{email}}\n- {{email|a@b.c}}\n`{{person|x}}`', brand), 'Ada Example Ltd\n- a@b.c\n`{{person|x}}`');
});
