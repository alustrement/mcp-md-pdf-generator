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
import { qrSvg } from './qr.mjs';

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Available blocks. `title: true`: the text after the name becomes a title
 * ("::: key Our commitment"). `look`: the look option of the brand that frames it.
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
  small: {}, // smaller text (dense slides, appendices)
  qr: { options: ['size'] }, // QR code of the text after the name, caption = content
};

/** Reads the braces at the end of a block line: {cols=2 .my-class}. */
function blockOptions(name, info, defaults) {
  const { look, options = [] } = BLOCKS[name];
  const [whole, inner = ''] = info.match(/\{([^{}]*)\}\s*$/) ?? [''];
  const classes = ['md-block', `md-${name}`];
  const style = [];
  for (const word of inner.match(/\w+="[^"]*"|\S+/g) ?? []) {
    const [, key, value] = word.match(/^(\w+)=(.+)$/) ?? [];
    if (/^\.[a-z][\w-]*$/i.test(word)) classes.push(word.slice(1));
    else if (!options.includes(key)) console.warn(`⚠ ::: ${name}: unknown option "${word}" (available: ${[...options.map((o) => `${o}=…`), '.class'].join(', ')})`);
    else if (key === 'size' && /^\d+(\.\d+)?(mm|cm|in|pt|px)$/.test(value)) style.push(`--qr-size: ${value}`);
    else if (key === 'cols' && /^[1-6]$/.test(value)) {
      classes.push('md-has-cols');
      style.push(`--cols: ${value}`);
    } else if (key === 'widths' && /^[1-9]\d?(:[1-9]\d?){1,5}$/.test(value)) {
      style.push(`grid-template-columns: ${value.split(':').map((n) => `minmax(0, ${n}fr)`).join(' ')}`);
    } else {
      const expected = { cols: '1 to 6', widths: 'proportions such as 1:2', size: 'a length such as 24mm' }[key];
      console.warn(`⚠ ::: ${name}: invalid ${key} "${value}" (expected: ${expected})`);
    }
  }
  if (look && defaults[look]) classes.push(`md-look-${defaults[look]}`);
  return { rest: info.slice(0, info.length - whole.length).trim(), classes, style: style.join('; ') };
}

/** QR codes: the code is drawn when the document is parsed. */
function qrCodes(state) {
  const { tokens } = state;
  for (let i = tokens.length - 1; i >= 0; i--) {
    const open = tokens[i];
    if (open.type !== 'container_qr_open') continue;
    if (!open.meta.title) throw new Error('::: qr: missing text (write it after the name: ::: qr https://example.com)');
    const close = closing(tokens, i);
    const caption = close > i + 1;
    open.meta.qr = qrSvg(open.meta.title);
    tokens[close].meta = { ...tokens[close].meta, caption };
    tokens.splice(i + 1, 0, Object.assign(new state.Token('html_block', '', 0), { level: open.level + 1, content: `</div>\n${caption ? '<div class="md-qr-caption">\n' : ''}` }));
  }
}

/** Index of the token that closes the one at `i`. */
function closing(tokens, i) {
  const { level } = tokens[i];
  let j = i + 1;
  while (j < tokens.length && !(tokens[j].level === level && tokens[j].nesting === -1)) j++;
  return j;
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
      const { rest, ...options } = blockOptions(name, t.info.trim().slice(name.length).trim(), look);
      t.meta = { ...t.meta, title: rest, ...options };
      t.info = `${name} ${rest}`;
    }
  });
  md.core.ruler.after('block_options', 'qr_codes', qrCodes);

  for (const [name, opt] of Object.entries(BLOCKS)) {
    md.use(container, name, {
      validate: (params) => params.trim().split(/\s+/)[0] === name,
      render(tokens, idx) {
        const token = tokens[idx];
        if (name === 'qr') return token.nesting === 1 ? `<div class="${token.meta.classes.join(' ')}"${token.meta.style && ` style="${token.meta.style}"`}>\n<div class="md-qr-code">${token.meta.qr}` : `${token.meta?.caption ? '</div>\n' : ''}</div>\n`;
        if (token.nesting !== 1) return '</div>\n';
        const { title, classes, style } = token.meta;
        const head = opt.title && title ? `<p class="md-title">${md.renderInline(title)}</p>\n` : '';
        return `<div class="${classes.join(' ')}"${style && ` style="${style}"`}>\n${head}`;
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

/** Markdown parser of documents. */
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
