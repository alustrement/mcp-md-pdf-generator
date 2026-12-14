// Interactive guide of the syntax: one file per topic in docs/guide, with a short
// explanation and an example that can be rendered in any brand. The printable cheat
// sheet is assembled from the same files.
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, loadBrand } from './brand.mjs';
import { buildDoc } from './doc.mjs';
import { parseSource, writeSource } from './frontmatter.mjs';
import { LOOK } from './look.mjs';
import { contactSheet } from './preview.mjs';
import { buildPrint } from './print.mjs';
import { buildSlides } from './slides.mjs';

const DIR = join(ROOT, 'docs/guide');
/** What an example can be rendered as. `block`: the content alone, without a page. */
export const OUTPUTS = ['block', 'doc', 'slides', 'print'];

// Stands for photo.jpg in the examples.
const PHOTO = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="120"><rect width="360" height="120" fill="#b9c4d0"/><circle cx="286" cy="36" r="15" fill="#fff"/><path d="M0 120 90 46l62 50 40-30 80 54z" fill="#8395a8"/></svg>'
).toString('base64')}`;
const withPhoto = (markdown) => markdown.replaceAll('(photo.jpg)', `(${PHOTO})`);

export const topics = () =>
  readdirSync(DIR)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const { data, content } = parseSource(readFileSync(join(DIR, f), 'utf8'));
      const [whole, , example] = content.match(/^(`{4,})markdown\n([\s\S]*?)\n\1$/m);
      return { aliases: [], look: [], ...data, name: f.replace(/^\d+-|\.md$/g, ''), text: content.replace(whole, '').trim(), example };
    });

export function findTopic(name) {
  const key = String(name).toLowerCase().replace(/^:+\s*/, '').trim();
  const all = topics();
  const topic = all.find((t) => t.name === key) ?? all.find((t) => t.aliases.includes(key));
  if (!topic) throw new Error(`Unknown topic: ${name} (available: ${all.map((t) => t.name).join(', ')})`);
  return topic;
}

/** List of the topics, by group. */
export const topicList = () =>
  Object.entries(Object.groupBy(topics(), (t) => t.group))
    .map(([group, list]) => `## ${group}\n\n${list.map((t) => `- **${t.name}**: ${t.summary}`).join('\n')}`)
    .join('\n\n');

const values = ({ values: v, range }) => (v ? Object.entries(v).map(([k, about]) => `\`${k}\` (${about})`).join(', ') : `${range[0]} to ${range[1]}`);
const fence = (code) => `${code.includes('```') ? '`````' : '```'}`;
const codeBlock = (code) => `${fence(code)}markdown\n${code}\n${fence(code)}`;

/** A topic as text: explanation, example, look options that change it, with their current value. */
export function topicText(topic, brandRef) {
  const { look } = loadBrand({ ref: brandRef });
  const options = topic.look.map((key) => `- \`${key}\`, ${LOOK[key].about}: ${values(LOOK[key])}. Here: ${look[key] === undefined ? 'not set' : `\`${look[key]}\``}.`);
  return [
    `# ${topic.title}`,
    topic.text,
    codeBlock(topic.example),
    options.length && `**Appearance**, set by \`look\` in the brand or in the document:\n\n${options.join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Renders an example, or any other Markdown, as a PNG image. */
export async function renderExample(markdown, { as = 'block', brand } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'md-pdf-guide-'));
  try {
    const file = join(dir, 'example.md');
    const { data, content } = parseSource(withPhoto(markdown));
    const front = as === 'block' ? { ...data, format: { size: [170, 600] }, margin: 8, text: 10.5, outputs: ['final'] } : data;
    writeFileSync(file, writeSource(content, front));
    const build = { block: buildPrint, print: buildPrint, doc: buildDoc, slides: buildSlides }[as];
    const [pdf] = await build(file, { brand, ...(as === 'slides' && { formats: ['pdf'] }) });
    return await contactSheet(pdf, { block: { dpi: 110, trim: true }, print: { width: 600, cols: 2 }, doc: { dpi: 50, cols: 4 }, slides: { dpi: 40, cols: 3 } }[as]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Examples that need the whole width of the page.
const WIDE = ['tables', 'diagrams', 'hero', 'kpis', 'steps', 'cards', 'foot', 'columns'];

/** Markdown of the printable cheat sheet, in the look of a brand. */
async function cheatsheet(brand) {
  const parts = [];
  for (const [group, list] of Object.entries(Object.groupBy(topics(), (t) => t.group))) {
    parts.push(`# ${group}`);
    for (const t of list) {
      parts.push(`## ${t.title}`, t.text);
      const inline = t.output === 'block' && !t.example.startsWith('---\n');
      const output = inline
        ? withPhoto(t.example).replace(/^## /gm, '### ') // not a section of the cheat sheet
        : `![](data:image/png;base64,${(await renderExample(t.example, { as: t.output, brand })).png.toString('base64')})`;
      if (inline && !WIDE.includes(t.name)) parts.push('::::::::: cols', ':::::::: col', codeBlock(t.example), '::::::::', ':::::::: col', output, '::::::::', ':::::::::');
      else parts.push(codeBlock(t.example), output);
    }
  }
  const rows = Object.entries(LOOK).map(([key, o]) => `| \`${key}\` | ${o.about} | ${values(o)} |`);
  parts.push('## Look options', ['| Option | Changes | Values |', '|---|---|---|', ...rows].join('\n'));
  return writeSource(parts.join('\n\n'), {
    lang: 'en',
    title: 'Markdown cheat sheet',
    subtitle: 'Documents, slide decks and print pieces share the same syntax.',
    cover: false,
    numbered: false,
    toc: false,
  });
}

export async function buildCheatsheet(out, { brand } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'md-pdf-guide-'));
  try {
    const file = join(dir, 'cheatsheet.md');
    writeFileSync(file, await cheatsheet(brand));
    return await buildDoc(file, { out, brand });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
