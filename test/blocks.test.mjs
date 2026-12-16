// Blocks: options that are gone, QR codes, image shapes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { ROOT, loadBrand, tokens } from '../lib/brand.mjs';
import { launch } from '../lib/browser.mjs';
import { lookCss } from '../lib/look.mjs';
import { createMd } from '../lib/markdown.mjs';

const { look } = loadBrand({ ref: 'default' });
const render = (src) => createMd('en', ROOT, look).render(src);

test('*** in an item stays a rule; foot, look and center are gone', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  assert.match(render('::: cards\n- **Offer** Text.\n\n  ***\n  More.\n:::\n'), /<hr>/);
  render('::: cards {foot="You get" look=filled}\n- **A** b\n:::\n');
  assert.deepEqual(warn.mock.calls.map((c) => c.arguments[0].match(/unknown option "(\w+)/)?.[1]), ['foot', 'look']);
  assert.doesNotMatch(render('::: center\nText\n:::\n'), /md-center/);
});

// QR codes ------------------------------------------------------------------

/** Text read back from the SVG of a code, drawn in black on white. */
async function decode(svg, px = 400) {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas');
  const jsQR = (await import('jsqr')).default;
  const sized = svg.replace('<svg class="md-qr-svg"', `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"`);
  const canvas = createCanvas(px, px);
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, px, px);
  g.drawImage(await loadImage(Buffer.from(sized)), 0, 0, px, px);
  return jsQR(g.getImageData(0, 0, px, px).data, px, px)?.data;
}

test('::: qr draws a code that reads back as its text', async () => {
  const { qrSvg } = await import('../lib/qr.mjs');
  for (const text of ['https://example.com/rendez-vous?a=1&b=2', 'Café, crème brûlée', 'x'.repeat(300)]) {
    assert.equal(await decode(qrSvg(text)), text);
  }
  assert.throws(() => qrSvg('x'.repeat(3000)), /too long/);
});

test('::: qr: size and caption', () => {
  const html = render('::: qr https://example.com {size=30mm}\n**Book** a call\n:::\n');
  assert.match(html, /^<div class="md-block md-qr" style="--qr-size: 30mm">\n<div class="md-qr-code"><svg class="md-qr-svg"/);
  assert.match(html, /<\/svg><\/div>\n<div class="md-qr-caption">\n<p><strong>Book<\/strong> a call<\/p>\n<\/div>\n<\/div>\n$/);
  assert.match(render('::: qr https://example.com\n:::\n'), /<\/svg><\/div>\n<\/div>\n$/);
  assert.throws(() => render('::: qr\n:::\n'), /missing text/);
});

// Image shapes -------------------------------------------------------------------

test('look.images shapes every photo, never logos', async () => {
  const { resolveLook } = await import('../lib/look.mjs');
  assert.equal(resolveLook({ images: 'leaf' }).images, 'leaf');
  assert.throws(() => resolveLook({ images: 'oval' }), /Invalid look.images: oval/);
  const brand = loadBrand({ ref: 'default' });
  assert.equal(brand.look.images, undefined, 'left out, each layout keeps its own');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    for (const kind of ['doc', 'slides']) {
      const css = [tokens(brand), readFileSync(join(ROOT, `themes/${kind}.css`), 'utf8'), lookCss({ ...brand.look, images: 'circle' }, kind)].join('\n');
      const wrap = { doc: ['<main>', '</main>'], slides: ['<section>', '</section>'] }[kind];
      const img = (cls) => `<img class="${cls}" style="width: 120px; height: 160px" src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>">`;
      await page.setContent(`<!doctype html><style>${css}</style>${wrap[0]}${img('portrait')}${img('')}${img('logo')}${wrap[1]}`);
      const radius = await page.evaluate(() => [...document.images].map((i) => getComputedStyle(i).borderBottomLeftRadius));
      assert.deepEqual(radius.slice(0, 2), ['50%', '50%'], `${kind}: look.images`);
      assert.notEqual(radius[2], '50%', `${kind}: logo`);
    }
  } finally {
    await browser.close();
  }
});
