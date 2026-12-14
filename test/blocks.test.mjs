// Blocks: item foot (*** in kpis, steps, cards and col).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Marp } from '@marp-team/marp-core';
import { ROOT, loadBrand, tokens } from '../lib/brand.mjs';
import { launch } from '../lib/browser.mjs';
import { topics } from '../lib/guide.mjs';
import { lookCss } from '../lib/look.mjs';
import { blocksMarkdown, createMd } from '../lib/markdown.mjs';

const { look } = loadBrand({ ref: 'default' });
const render = (src) => createMd('en', ROOT, look).render(src);

const STEPS = `::: steps {cols=3 foot="You get"}
1. **Listen** Interviews with staff and visitors, on site and by phone, over two weeks.

   ***
   A summary of the needs.
2. **Design** Two layouts.

   ***
   ###### Deliverable
   Plans, tested on site.
3. **Build** Works by zone.
:::
`;

test('a block without *** is left as it is', () => {
  assert.equal(
    render('::: cards {cols=2}\n- **Garden room** A covered terrace.\n- **Evening access** Badge entry.\n:::\n'),
    '<div class="md-block md-cards md-has-cols md-look-outline" style="--cols: 2">\n<ul>\n<li><strong>Garden room</strong> A covered terrace.</li>\n<li><strong>Evening access</strong> Badge entry.</li>\n</ul>\n</div>\n'
  );
  for (const t of topics().filter((t) => !t.example.includes('***'))) assert.doesNotMatch(render(t.example), /md-body|md-foot|md-with-foot/, t.name);
});

test('*** splits an item into body and foot, with the label of the block', () => {
  const html = render(STEPS);
  assert.match(html, /class="md-block md-steps md-has-cols md-look-outline md-with-foot"/);
  assert.equal(html.match(/<div class="md-body">/g).length, 3);
  assert.match(html, /<div class="md-foot">\n<p class="md-foot-label">You get<\/p>\n<p>A summary of the needs.<\/p>\n<\/div>/);
  // ###### in the foot replaces the label.
  assert.match(html, /<div class="md-foot">\n<h6[^>]*>Deliverable<\/h6>\n<p>Plans, tested on site.<\/p>/);
  // An item without *** gets an empty foot, so that the others stay lined up.
  assert.match(html, /Works by zone.<\/p>\n<\/div>\n<div class="md-foot md-foot-empty"><\/div>/);
  assert.doesNotMatch(html, /<hr>/);
});

test('feet in a tight list, in kpis, in columns and with nested blocks', () => {
  assert.match(render('::: kpis\n- **340** visitors\n  ***\n  Source: survey\n:::\n'), /<div class="md-body">\n<strong>340<\/strong> visitors<\/div>\n<div class="md-foot">\nSource: survey<\/div>/);
  const cols = render('::::: cols {foot="Price"}\n:::: col\n### Basic\n\n***\n**990**\n::::\n:::: col\n### Full\n::::\n:::::\n');
  assert.match(cols, /md-cols md-with-foot/);
  assert.match(cols, /<p class="md-foot-label">Price<\/p>\n<p><strong>990<\/strong><\/p>/);
  const nested = render(':::: cards {foot="You get"}\n- **Offer** Text.\n\n  ***\n  ::: checks\n  - One\n  - Two\n  :::\n::::\n');
  assert.match(nested, /<div class="md-foot">\n<p class="md-foot-label">You get<\/p>\n<div class="md-block md-checks">/);
  // A rule outside an item stays a rule.
  assert.match(render('::: note\nText\n\n***\n\nMore\n:::\n'), /<hr>/);
});

test('slides: *** in an item does not start a new slide', () => {
  const marp = new Marp({ html: true }).use(blocksMarkdown, look);
  const { html } = marp.render(`# One\n\n${STEPS}\n---\n\n# Two\n`);
  assert.equal(html.match(/<section/g).length, 2);
  assert.match(html, /md-foot-label/);
});

for (const kind of ['doc', 'slides']) {
  test(`${kind}: the feet of a row start at the same height, the items end together`, async () => {
    const brand = loadBrand({ ref: 'default' });
    const css = [tokens(brand), readFileSync(join(ROOT, `themes/${kind}.css`), 'utf8'), lookCss(brand.look, kind)].join('\n');
    const browser = await launch();
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 1280, height: 720 });
      await page.setContent(`<!doctype html><style>${css}</style><body><section style="width: 1100px">${render(STEPS)}</section></body>`);
      const boxes = await page.evaluate(() =>
        [...document.querySelectorAll('.md-steps li:has(> .md-foot:not(.md-foot-empty))')].map((li) => ({ foot: li.querySelector('.md-foot').getBoundingClientRect().top, bottom: li.getBoundingClientRect().bottom, text: li.querySelector('.md-body').lastElementChild.getBoundingClientRect().bottom }))
      );
      assert.ok(boxes[0].text > boxes[1].text + 10, 'the first body is the longest');
      for (const b of boxes) {
        assert.ok(Math.abs(b.foot - boxes[0].foot) < 0.5, JSON.stringify(boxes));
        assert.ok(Math.abs(b.bottom - boxes[0].bottom) < 0.5, JSON.stringify(boxes));
      }
    } finally {
      await browser.close();
    }
  });
}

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

test('::: qr draws a code that reads back as its text, with or without a logo', async () => {
  const { qrSvg, qrIcon } = await import('../lib/qr.mjs');
  for (const text of ['https://example.com/rendez-vous?a=1&b=2', 'Café, crème brûlée', 'x'.repeat(300)]) {
    assert.equal(await decode(qrSvg(text).svg), text);
    assert.equal(await decode(qrSvg(text, { icon: qrIcon(':calendar_month:', 'outlined') }).svg), text);
    assert.equal(await decode(qrSvg(text, { logo: true }).svg), text);
  }
  assert.throws(() => qrSvg('x'.repeat(3000)), /too long/);
  assert.throws(() => qrIcon(':no_such_symbol:', 'outlined'), /unknown pictogram/);
});

test('::: qr: options, caption and logo image', () => {
  const html = render('::: qr https://example.com {size=30mm color=accentDark logo=:star:}\n**Book** a call\n:::\n');
  assert.match(html, /^<div class="md-block md-qr" style="--qr-size: 30mm; --qr-ink: var\(--accent-dark\)">\n<div class="md-qr-code"><svg class="md-qr-svg"/);
  assert.match(html, /<\/svg><\/svg><\/div>\n<div class="md-qr-caption">\n<p><strong>Book<\/strong> a call<\/p>\n<\/div>\n<\/div>\n$/);
  const image = render('::: qr https://example.com {logo="data:image/png;base64,AAAA"}\n:::\n');
  assert.match(image, /<img src="data:image\/png;base64,AAAA" alt="" class="md-qr-logo" style="width: \d+(\.\d+)?%"><\/div>\n<\/div>\n$/);
  assert.throws(() => render('::: qr\n:::\n'), /missing text/);
});

// Hero ------------------------------------------------------------------------

const HERO = `::: hero {image=left width=30%}
###### Our method
# A ==clear== method

The introduction.

![Portrait](data:image/png;base64,AAAA){.shape-leaf}
:::
`;

test('::: hero: the image goes beside the text, the first heading is the title', () => {
  const html = render(HERO);
  assert.match(html, /^<div class="md-block md-hero md-hero-left" style="--hero-media: 30%">\n<div class="md-hero-text">\n<h6[^>]*>Our method<\/h6>\n<h1 class="md-hero-title"[^>]*>/);
  assert.match(html, /<p>The introduction.<\/p>\n<\/div>\n<div class="md-hero-media">\n<p><img src="data:image\/png;base64,AAAA" alt="Portrait" class="shape-leaf"><\/p>\n<\/div>\n<\/div>\n$/);
  assert.doesNotMatch(render('::: hero\n## No image\n\nText.\n:::\n'), /md-hero-media/);
});

test('documents: the title of a hero is neither numbered nor in the contents', async () => {
  const { parseBody } = await import('../lib/doc.mjs');
  const md = createMd('en', ROOT, look);
  const body = parseBody(md, `${HERO}\n# Context\n\n## Detail\n\n# Approach\n`, {}, look);
  assert.deepEqual(body.headings.map((h) => [h.lvl, h.label]), [[1, '1'], [2, '1.1'], [1, '2']]);
  assert.match(body.html, /<h1 class="md-hero-title"[^>]*>A <mark>clear<\/mark> method<\/h1>/);
});

test('print: on A4, the title of a hero sits between # and ##', async () => {
  const brand = loadBrand({ ref: 'default' });
  const css = [tokens(brand), ...['doc', 'print'].map((k) => readFileSync(join(ROOT, `themes/${k}.css`), 'utf8')), lookCss(brand.look, 'print')].join('\n');
  const vars = '--trim-w: 210mm; --trim-h: 297mm; --zoom: 1.0476;';
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><style>${css} :root { ${vars} }</style><main class="md-content"><h1>A</h1>${render(HERO)}<h2>B</h2></main>`);
    const pt = await page.evaluate(() => ['h1', '.md-hero-title', 'h2'].map((s) => (parseFloat(getComputedStyle(document.querySelector(s)).fontSize) * 0.75 * 1.0476).toFixed(1)));
    assert.deepEqual(pt.map(Number).map(Math.round), [40, 25, 16]);
  } finally {
    await browser.close();
  }
});

// Image shapes -------------------------------------------------------------------

test('look.images shapes every photo, {.shape-…} one of them, never logos', async () => {
  const { resolveLook } = await import('../lib/look.mjs');
  assert.equal(resolveLook({ images: 'leaf' }).images, 'leaf');
  assert.throws(() => resolveLook({ images: 'oval' }), /Invalid look.images: oval/);
  const brand = loadBrand({ ref: 'default' });
  assert.equal(brand.look.images, undefined, 'left out, each layout keeps its own');
  const browser = await launch();
  try {
    const page = await browser.newPage();
    for (const kind of ['doc', 'slides', 'print']) {
      const css = [tokens(brand), ...(kind === 'print' ? ['doc', 'print'] : [kind]).map((k) => readFileSync(join(ROOT, `themes/${k}.css`), 'utf8')), lookCss({ ...brand.look, images: 'circle' }, kind)].join('\n');
      const wrap = { doc: ['<main>', '</main>'], slides: ['<section>', '</section>'], print: ['<main class="md-content" style="--zoom: 1">', '</main>'] }[kind];
      const img = (cls) => `<img class="${cls}" style="width: 120px; height: 160px" src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>">`;
      await page.setContent(`<!doctype html><style>${css}</style>${wrap[0]}${img('portrait')}${img('shape-leaf')}${img('shape-square')}${img('logo')}${wrap[1]}`);
      const radius = await page.evaluate(() => [...document.images].map((i) => getComputedStyle(i).borderBottomLeftRadius));
      assert.equal(radius[0], '50%', `${kind}: look.images`);
      assert.match(radius[1], /^min\(36%, /, `${kind}: leaf, 36 % of the width at most`);
      assert.equal(radius[2], '0px', `${kind}: square`);
      assert.notEqual(radius[3], '50%', `${kind}: logo`);
    }
  } finally {
    await browser.close();
  }
});
