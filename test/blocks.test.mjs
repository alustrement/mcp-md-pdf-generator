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
