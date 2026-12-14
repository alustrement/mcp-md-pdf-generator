// Markdown extensions shared by documents and slides: blocks (::: note, ::: key,
// ::: kpis…), ==highlight==, :pictograms:, {.class} attributes, footnotes.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import MarkdownIt from 'markdown-it';
import container from 'markdown-it-container';
import attrs from 'markdown-it-attrs';
import mark from 'markdown-it-mark';
import footnote from 'markdown-it-footnote';
import { ISOLATED, dataUri } from './brand.mjs';
import { icons } from './icons.mjs';
import { BLOCK_LOOKS } from './look.mjs';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Available blocks. `title: true`: the text after the name becomes a title
 * ("::: key Our commitment"). `look`: the look option that applies to it.
 * `options`: settings accepted in braces ("::: cards {cols=2}").
 */
export const BLOCKS = {
  note: { title: true, look: 'notes' }, // tinted box, accent rule
  warn: { title: true, look: 'notes' }, // point of attention, highlight rule
  key: { title: true }, // dark panel (key message)
  quote: { title: true }, // pull quote, title = author
  cols: { options: ['widths'] }, // equal columns, holding ::: col blocks
  col: {},
  kpis: { look: 'kpis', options: ['cols'] }, // list → key figures ("- **+30%** time saved")
  steps: { look: 'steps', options: ['cols'] }, // numbered list → steps with highlighted numbers
  checks: {}, // list → check marks
  cards: { look: 'cards', options: ['cols'] }, // list → cards, the leading **bold** becomes the title
  center: {}, // centered content
  small: {}, // smaller text (dense slides, appendices)
  face: {}, // print: one side of the piece ("::: face back dark")
  bottom: {}, // print: content pushed to the bottom of the face
  band: {}, // print: dark strip across the face
};

/** Reads the braces at the end of a block line: {cols=2 look=outline .my-class}. */
function blockOptions(name, info, defaults) {
  const { look, options = [] } = BLOCKS[name];
  const [whole, inner = ''] = info.match(/\{([^{}]*)\}\s*$/) ?? [''];
  const classes = ['md-block', `md-${name}`];
  let style = '';
  let chosen = look && defaults[look];
  const accepted = [...options, ...(look ? ['look'] : [])];
  for (const word of inner.split(/\s+/).filter(Boolean)) {
    const [, key, value] = word.match(/^(\w+)=(.+)$/) ?? [];
    if (/^\.[a-z][\w-]*$/i.test(word)) classes.push(word.slice(1));
    else if (!accepted.includes(key)) console.warn(`⚠ ::: ${name}: unknown option "${word}" (available: ${[...accepted.map((o) => `${o}=…`), '.class'].join(', ')})`);
    else if (key === 'look' && BLOCK_LOOKS.includes(value)) chosen = value;
    else if (key === 'cols' && /^[1-6]$/.test(value)) {
      classes.push('md-has-cols');
      style = `--cols: ${value}`;
    } else if (key === 'widths' && /^[1-9]\d?(:[1-9]\d?){1,5}$/.test(value)) {
      style = `grid-template-columns: ${value.split(':').map((n) => `minmax(0, ${n}fr)`).join(' ')}`;
    } else {
      const expected = { look: BLOCK_LOOKS.join(', '), cols: '1 to 6', widths: 'proportions such as 1:2' }[key];
      console.warn(`⚠ ::: ${name}: invalid ${key} "${value}" (expected: ${expected})`);
    }
  }
  if (chosen) classes.push(`md-look-${chosen}`);
  return { rest: info.slice(0, info.length - whole.length).trim(), attributes: `class="${classes.join(' ')}"${style && ` style="${style}"`}` };
}

/** `look`: resolved look of the brand, see look.mjs. */
export function blocksMarkdown(md, look) {
  // markdown-it refuses SVG data URIs; in an image, they can neither run scripts nor load files.
  const validate = md.validateLink;
  md.validateLink = (url) => /^data:image\/svg\+xml[;,]/i.test(url) || validate(url);
  if (ISOLATED) isolatedImages(md);
  md.use(mark).use(icons, look?.icons).use(footnote).use(attrs, { allowedAttributes: ['id', 'class', 'style', 'width', 'height'] });

  // Set aside before the attributes plugin removes the braces it finds.
  md.core.ruler.before('curly_attributes', 'block_options', ({ tokens }) => {
    for (const t of tokens) {
      const [, name] = t.type.match(/^container_(\w+)_open$/) ?? [];
      if (!name) continue;
      const { rest, attributes } = blockOptions(name, t.info.trim().slice(name.length).trim(), look);
      t.meta = { ...t.meta, title: rest, attributes };
      t.info = `${name} ${rest}`;
    }
  });

  for (const [name, opt] of Object.entries(BLOCKS)) {
    md.use(container, name, {
      validate: (params) => params.trim().split(/\s+/)[0] === name,
      render(tokens, idx) {
        const token = tokens[idx];
        if (token.nesting !== 1) return '</div>\n';
        const { title, attributes } = token.meta;
        const head = opt.title && title ? `<p class="md-title">${md.renderInline(title)}</p>\n` : '';
        return `<div ${attributes}>\n${head}`;
      },
    });
  }
  return md;
}

/** Hosted builds: only data URIs are available (brand images are turned into them). */
function isolatedImages(md) {
  md.core.ruler.after('inline', 'isolated_images', ({ tokens }) => {
    for (const t of tokens.flatMap((token) => token.children ?? [])) {
      const src = t.type === 'image' && t.attrGet('src');
      if (src && !/^data:/i.test(src)) {
        console.warn(`⚠ Image not loaded: ${src.slice(0, 100)} (only the images of the brand and data: URIs are available here)`);
      }
    }
  });
}

/** Markdown parser of documents and print pieces. */
export function createMd(lang, baseDir, look) {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: true,
    quotes: lang === 'fr' ? ['«\u00a0', '\u00a0»', '“', '”'] : '“”‘’',
  });
  blocksMarkdown(md, look);

  // Local images are embedded, so the HTML output stays self-contained.
  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const t = tokens[idx];
    const src = t.attrGet('src');
    if (src && !ISOLATED && !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) {
      const file = resolve(baseDir, decodeURI(src));
      if (existsSync(file)) t.attrSet('src', dataUri(file));
      else console.warn(`⚠ Image not found: ${file}`);
    }
    return image(tokens, idx, options, env, self);
  };
  return md;
}
