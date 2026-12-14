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
  cols: { options: ['widths', 'foot'] }, // equal columns, holding ::: col blocks
  col: {},
  kpis: { look: 'kpis', options: ['cols', 'foot'] }, // list → key figures ("- **+30%** time saved")
  steps: { look: 'steps', options: ['cols', 'foot'] }, // numbered list → steps with highlighted numbers
  checks: {}, // list → check marks
  cards: { look: 'cards', options: ['cols', 'foot'] }, // list → cards, the leading **bold** becomes the title
  center: {}, // centered content
  small: {}, // smaller text (dense slides, appendices)
  face: {}, // print: one side of the piece ("::: face back dark")
  bottom: {}, // print: content pushed to the bottom of the face
  band: {}, // print: dark strip across the face
};

/** Reads the braces at the end of a block line: {cols=2 look=outline foot="You get" .my-class}. */
function blockOptions(name, info, defaults) {
  const { look, options = [] } = BLOCKS[name];
  const [whole, inner = ''] = info.match(/\{([^{}]*)\}\s*$/) ?? [''];
  const classes = ['md-block', `md-${name}`];
  let style = '';
  let foot;
  let chosen = look && defaults[look];
  const accepted = [...options, ...(look ? ['look'] : [])];
  for (const word of inner.match(/\w+="[^"]*"|\S+/g) ?? []) {
    const [, key, value] = word.match(/^(\w+)=(?:"([^"]*)"|(.+))$/)?.filter((v) => v !== undefined) ?? [];
    if (/^\.[a-z][\w-]*$/i.test(word)) classes.push(word.slice(1));
    else if (!accepted.includes(key)) console.warn(`⚠ ::: ${name}: unknown option "${word}" (available: ${[...accepted.map((o) => `${o}=…`), '.class'].join(', ')})`);
    else if (key === 'foot') foot = value;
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
  return { rest: info.slice(0, info.length - whole.length).trim(), classes, style, foot };
}

/** Index of the token that closes the one at `i`. */
function closing(tokens, i) {
  const { level } = tokens[i];
  let j = i + 1;
  while (j < tokens.length && !(tokens[j].level === level && tokens[j].nesting === -1)) j++;
  return j;
}

/**
 * Item foot: in an item of kpis, steps or cards, or in a col, a *** rule separates the
 * body from the foot. Each part is wrapped (div.md-body, div.md-foot) so that the
 * stylesheets can line up the feet of a row; a block without any *** is left as it is.
 */
function itemFeet() {
  return (state) => {
    const { tokens } = state;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const block = tokens[i];
      const [, name] = block.type.match(/^container_(kpis|steps|cards|cols)_open$/) ?? [];
      if (!name) continue;
      const end = closing(tokens, i);
      const parts = [];
      for (let j = i + 1; j < end; j++) {
        const t = tokens[j];
        const direct = name === 'cols' ? t.type === 'container_col_open' && t.level === block.level + 1 : t.type === 'list_item_open' && t.level === block.level + 2;
        if (!direct) continue;
        const close = closing(tokens, j);
        const rule = tokens.slice(j + 1, close).findIndex((c) => c.type === 'hr' && c.level === t.level + 1);
        parts.push({ open: j, close, rule: rule === -1 ? -1 : j + 1 + rule });
        j = close;
      }
      if (!parts.some((p) => p.rule !== -1)) continue;

      block.meta.classes.push('md-with-foot');
      const token = (type, level, meta) => Object.assign(new state.Token(type, 'div', 0), { level, meta, block: true });
      for (const { open, close, rule } of parts.reverse()) {
        const level = tokens[open].level + 1;
        const own = rule !== -1 && tokens[rule + 1]?.type === 'heading_open' && tokens[rule + 1].tag === 'h6';
        const label = rule !== -1 && !own ? block.meta.foot : undefined;
        tokens.splice(close, 0, ...(rule === -1 ? [token('md_body_close', level), token('md_foot_open', level, { empty: true }), token('md_foot_close', level)] : [token('md_foot_close', level)]));
        if (rule !== -1) tokens.splice(rule, 1, token('md_body_close', level), token('md_foot_open', level, { label }));
        tokens.splice(open + 1, 0, token('md_body_open', level));
      }
    }
  };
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
  md.core.ruler.after('block_options', 'item_feet', itemFeet());
  md.renderer.rules.md_body_open = () => '<div class="md-body">\n';
  md.renderer.rules.md_foot_open = (tokens, idx) => {
    const { label, empty } = tokens[idx].meta;
    if (empty) return '<div class="md-foot md-foot-empty">';
    return `<div class="md-foot">\n${label ? `<p class="md-foot-label">${md.renderInline(label)}</p>\n` : ''}`;
  };
  md.renderer.rules.md_body_close = md.renderer.rules.md_foot_close = () => '</div>\n';

  for (const [name, opt] of Object.entries(BLOCKS)) {
    md.use(container, name, {
      validate: (params) => params.trim().split(/\s+/)[0] === name,
      render(tokens, idx) {
        const token = tokens[idx];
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
