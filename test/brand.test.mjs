// Identity, look, block options, guide, and neutrality of the public files.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { ROOT, loadBrand } from '../lib/brand.mjs';
import { buildDoc } from '../lib/doc.mjs';
import { parseSource } from '../lib/frontmatter.mjs';
import { findTopic, renderExample, topics } from '../lib/guide.mjs';
import { LOOK } from '../lib/look.mjs';
import { iconPaths } from '../lib/icons.mjs';
import { BLOCKS, createMd } from '../lib/markdown.mjs';

const dir = mkdtempSync(join(tmpdir(), 'md-pdf-brand-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const acme = join(dir, 'acme');
mkdirSync(acme);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>';
for (const f of ['portrait.svg', 'logo.svg']) writeFileSync(join(acme, f), SVG);
writeFileSync(
  join(acme, 'brand.json'),
  JSON.stringify({
    schema: 1,
    identity: { person: 'Ada Martin', role: 'Baker', company: 'Acme', email: 'ada@acme.test', phone: '1', linkedin: 'in/ada', website: 'acme.test' },
    images: { portrait: 'portrait.svg', logo: 'logo.svg' },
    look: { cards: 'filled' },
  })
);
const load = (data) => loadBrand({ ref: acme, data });

test('identity: the document completes the brand, without mixing people or companies', () => {
  const role = load({ identity: { role: 'Founder' } });
  assert.deepEqual([role.identity.role, role.identity.email, Object.keys(role.images)], ['Founder', 'ada@acme.test', ['portrait', 'logo']]);
  assert.equal(load({ identity: { person: ' ada martin' } }).identity.email, 'ada@acme.test');

  const colleague = load({ identity: { person: 'Bob Stone', email: 'bob@acme.test' } });
  assert.deepEqual(colleague.identity, { person: 'Bob Stone', email: 'bob@acme.test', company: 'Acme', website: 'acme.test' });
  assert.deepEqual(Object.keys(colleague.images), ['logo']);

  const other = load({ identity: { company: 'Other' } });
  assert.deepEqual([other.identity, other.images], [{ company: 'Other' }, {}]);

  assert.throws(() => load({ identity: { phone: 33612345678 } }), /Invalid identity\.phone: put it in quotes/);
  assert.throws(() => load({ identity: 'Ada' }), /Invalid identity/);
});

test('look: document, then brand, then neutral theme', () => {
  const { look } = load({ look: { corners: 'square' } });
  assert.deepEqual([look.corners, look.cards, look.tables], ['square', 'filled', loadBrand({ ref: 'default' }).look.tables]);
  assert.deepEqual(Object.keys(loadBrand({ ref: 'default' }).look), Object.keys(LOOK).filter((key) => !LOOK[key].optional));
  assert.throws(() => load({ look: { corner: 'square' } }), /Unknown look option: corner \(available: corners, /);
  assert.throws(() => load({ look: { cards: 'shiny' } }), /Invalid look\.cards: shiny \(expected: rule, outline, filled, plain\)/);
  assert.throws(() => load({ look: { headingWeight: 'bold' } }), /Invalid look\.headingWeight: bold \(expected: 400 to 900\)/);
});

test('options of a block', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const open = (line) => createMd('en', dir, load({}).look).render(`${line}\n- **A** b\n:::\n`).match(/^<div [^>]*>/)[0];
  assert.equal(open('::: cards'), '<div class="md-block md-cards md-look-filled">');
  assert.equal(open('::: cards {cols=2 look=rule .mine}'), '<div class="md-block md-cards md-has-cols mine md-look-rule" style="--cols: 2">');
  assert.match(createMd('en', dir, load({}).look).render('::: note My title {look=plain}\nText\n:::'), /md-look-plain">\n<p class="md-title">My title<\/p>/);
  assert.match(open('::: cols {widths=1:2}'), /grid-template-columns: minmax\(0, 1fr\) minmax\(0, 2fr\)/);
  assert.equal(warn.mock.callCount(), 0);
  assert.equal(open('::: cards {cols=2;color:red}'), '<div class="md-block md-cards md-look-filled">');
  assert.match(warn.mock.calls[0].arguments[0], /::: cards: invalid cols/);
});

test('a file without a frontmatter is accepted', async () => {
  assert.deepEqual(parseSource('# Title\n\n---\n\nText').data, {});
  const file = join(dir, 'plain.md');
  writeFileSync(file, '# Title\n\nText\n');
  assert.equal((await buildDoc(file, { brand: 'default' })).length, 1);
});

test('guide: every block has a topic, and every example renders without a warning', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  for (const name of Object.keys(BLOCKS)) findTopic(name);
  assert.equal(findTopic('::: cards').name, 'cards');
  assert.throws(() => findTopic('nothing'), /Unknown topic: nothing \(available: headings, /);
  for (const topic of topics()) {
    for (const key of topic.look) assert.ok(LOOK[key], `${topic.name}: ${key}`);
    const { png } = await renderExample(topic.example, { as: topic.output, brand: 'default' });
    assert.ok(png.length > 1000, topic.name);
    assert.deepEqual(warn.mock.calls.map((c) => c.arguments[0]).filter((m) => m.startsWith('⚠')), [], topic.name);
  }
});

test('the reference lists every look option and value', () => {
  const doc = readFileSync(join(ROOT, 'docs/syntax.md'), 'utf8');
  for (const [key, { values = {} }] of Object.entries(LOOK)) {
    const row = doc.split('\n').find((l) => l.startsWith(`| \`${key}\` |`));
    assert.ok(row, key);
    for (const value of Object.keys(values)) assert.ok(row.includes(`\`${value}\``), `${key}: ${value}`);
  }
});

test('pictograms: any Material Symbol, in the style of the brand, moved into the title of an item', () => {
  const md = createMd('en', dir, { ...loadBrand({ ref: 'default' }).look, icons: 'rounded' });
  const html = md.render('::: cards\n- :shield: **Security** Your data.\n:::\n\nAt 10:30:00, :nothing: and a:star: stay; :rocket_launch: and :star-fill: do not.\n');
  assert.match(html, /<li><strong><span class="md-icon md-icon-shield" aria-hidden="true"><svg viewBox="0 -960 960 960" fill="currentColor"><path d="[^"]+"\/><\/svg><\/span>Security<\/strong> Your data\.<\/li>/);
  assert.match(html, /At 10:30:00, :nothing: and a:star: stay; <span class="md-icon md-icon-rocket_launch".*<span class="md-icon md-icon-star-fill"/);
  assert.equal(html.match(/md-icon-shield[\s\S]*?<path d="([^"]+)"/)[1], iconPaths('shield', 'rounded').match(/d="([^"]+)"/)[1]);
  assert.notEqual(iconPaths('shield', 'rounded'), iconPaths('shield', 'sharp'));
  assert.equal(iconPaths('../package', 'rounded'), undefined);
  assert.match(md.renderInline(':info: Good to know'), /^<span class="md-icon md-icon-info".*<\/span> Good to know$/);
});
