// ==Highlight==: the look's stroke or marker pen in headings, a thin underline in running text.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT, loadBrand, tokens } from '../lib/brand.mjs';
import { launch } from '../lib/browser.mjs';
import { lookCss } from '../lib/look.mjs';

const HTML = '<h2 id="h">A <mark>title</mark></h2><div class="md-title" id="t">A <mark>block</mark></div><p id="p">Some <mark>text</mark></p>';

async function styles(kind, highlight) {
  const brand = loadBrand({ ref: 'default' });
  const look = { ...brand.look, highlight };
  const css = [tokens(brand), readFileSync(join(ROOT, `themes/${kind}.css`), 'utf8'), lookCss(look, kind)].join('\n');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><style>${css}</style><body><section>${HTML}</section></body>`);
    return await page.evaluate(() =>
      Object.fromEntries(['h', 't', 'p'].map((id) => {
        const mark = document.querySelector(`#${id} mark`);
        const s = getComputedStyle(mark);
        return [id, { line: s.textDecorationLine, ratio: parseFloat(s.textDecorationThickness) / parseFloat(s.fontSize), background: s.backgroundColor }];
      })));
  } finally {
    await browser.close();
  }
}

for (const kind of ['doc', 'slides']) {
  test(`${kind}: thick stroke in headings, thin underline in running text`, async () => {
    const s = await styles(kind, 'underline');
    for (const id of ['h', 't']) assert.ok(s[id].line === 'underline' && s[id].ratio > 0.3, `${id}: ${JSON.stringify(s[id])}`);
    assert.ok(s.p.line === 'underline' && s.p.ratio < 0.12, JSON.stringify(s.p));
  });

  test(`${kind}: marker pen in headings only`, async () => {
    const s = await styles(kind, 'marker');
    for (const id of ['h', 't']) assert.ok(s[id].line === 'none' && s[id].background !== 'rgba(0, 0, 0, 0)', `${id}: ${JSON.stringify(s[id])}`);
    assert.ok(s.p.line === 'underline' && s.p.ratio < 0.12 && s.p.background === 'rgba(0, 0, 0, 0)', JSON.stringify(s.p));
  });

  test(`${kind}: colored text everywhere`, async () => {
    const s = await styles(kind, 'text');
    for (const id of ['h', 't', 'p']) assert.equal(s[id].line, 'none', id);
  });
}
