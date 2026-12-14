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
import { qrIcon, qrSvg } from './qr.mjs';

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
  qr: { options: ['size', 'color', 'logo'] }, // QR code of the text after the name, caption = content
  hero: { options: ['image', 'width'] }, // title, introduction and an image beside them
};

/** Brand colors that a QR code can be drawn in: dark enough to be read. */
const QR_COLORS = ['ink', 'body', 'accent', 'accentDark', 'band'];

/** Reads the braces at the end of a block line: {cols=2 look=outline foot="You get" .my-class}. */
function blockOptions(name, info, defaults) {
  const { look, options = [] } = BLOCKS[name];
  const [whole, inner = ''] = info.match(/\{([^{}]*)\}\s*$/) ?? [''];
  const classes = ['md-block', `md-${name}`];
  const style = [];
  let foot;
  let logo;
  let chosen = look && defaults[look];
  const accepted = [...options, ...(look ? ['look'] : [])];
  for (const word of inner.match(/\w+="[^"]*"|\S+/g) ?? []) {
    const [, key, value] = word.match(/^(\w+)=(?:"([^"]*)"|(.+))$/)?.filter((v) => v !== undefined) ?? [];
    if (/^\.[a-z][\w-]*$/i.test(word)) classes.push(word.slice(1));
    else if (!accepted.includes(key)) console.warn(`⚠ ::: ${name}: unknown option "${word}" (available: ${[...accepted.map((o) => `${o}=…`), '.class'].join(', ')})`);
    else if (key === 'foot') foot = value;
    else if (key === 'logo') logo = value;
    else if (key === 'image' && ['left', 'right'].includes(value)) value === 'left' && classes.push('md-hero-left');
    else if (key === 'width' && /^[1-9]\d%$/.test(value)) style.push(`--hero-media: ${value}`);
    else if (key === 'size' && /^\d+(\.\d+)?(mm|cm|in|pt|px)$/.test(value)) style.push(`--qr-size: ${value}`);
    else if (key === 'color' && QR_COLORS.includes(value)) style.push(`--qr-ink: var(--${value.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)})`);
    else if (key === 'look' && BLOCK_LOOKS.includes(value)) chosen = value;
    else if (key === 'cols' && /^[1-6]$/.test(value)) {
      classes.push('md-has-cols');
      style.push(`--cols: ${value}`);
    } else if (key === 'widths' && /^[1-9]\d?(:[1-9]\d?){1,5}$/.test(value)) {
      style.push(`grid-template-columns: ${value.split(':').map((n) => `minmax(0, ${n}fr)`).join(' ')}`);
    } else {
      const expected = { look: BLOCK_LOOKS.join(', '), cols: '1 to 6', widths: 'proportions such as 1:2', size: 'a length such as 24mm', color: QR_COLORS.join(', '), image: 'left, right', width: 'a percentage such as 30%' }[key];
      console.warn(`⚠ ::: ${name}: invalid ${key} "${value}" (expected: ${expected})`);
    }
  }
  if (chosen) classes.push(`md-look-${chosen}`);
  return { rest: info.slice(0, info.length - whole.length).trim(), classes, style: style.join('; '), foot, logo };
}

/**
 * QR codes: the code is drawn when the document is parsed; an image used as a logo
 * becomes an image token, so that it is embedded like the others.
 */
function qrCodes(iconStyle) {
  return (state) => {
    const { tokens } = state;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const open = tokens[i];
      if (open.type !== 'container_qr_open') continue;
      const { title: text, logo } = open.meta;
      if (!text) throw new Error('::: qr: missing text (write it after the name: ::: qr https://example.com)');
      const icon = qrIcon(logo, iconStyle);
      const { svg, logoShare } = qrSvg(text, { icon, logo: !!logo && !icon });
      const close = closing(tokens, i);
      const caption = close > i + 1;
      open.meta.qr = svg;
      tokens[close].meta = { ...tokens[close].meta, caption };
      const after = Object.assign(new state.Token('html_block', '', 0), { level: open.level + 1, content: `</div>\n${caption ? '<div class="md-qr-caption">\n' : ''}` });
      const inserted = [after];
      if (logo && !icon) {
        if (ISOLATED && !/^data:/i.test(logo)) console.warn(`⚠ QR code logo not loaded: ${logo.slice(0, 100)} (only the images of the brand and data: URIs are available here)`);
        const image = Object.assign(new state.Token('image', 'img', 0), { children: [], content: '' });
        image.attrs = [['src', logo], ['alt', ''], ['class', 'md-qr-logo'], ['style', `width: ${+(logoShare * 100).toFixed(2)}%`]];
        inserted.unshift(Object.assign(new state.Token('inline', '', 0), { level: open.level + 1, children: [image], content: '' }));
      }
      tokens.splice(i + 1, 0, ...inserted);
    }
  };
}

/** Class of the title of a hero block: documents leave it out of the numbering and the contents. */
export const HERO_TITLE = 'md-hero-title';

/**
 * Hero blocks: the first paragraph made only of an image goes beside the text (the
 * stylesheets set its side and width), the first heading becomes the title.
 */
function heroBlocks() {
  return (state) => {
    const { tokens } = state;
    const html = (content, level) => Object.assign(new state.Token('html_block', '', 0), { content, level });
    for (let i = tokens.length - 1; i >= 0; i--) {
      const open = tokens[i];
      if (open.type !== 'container_hero_open') continue;
      const close = closing(tokens, i);
      const inner = open.level + 1;
      const title = tokens.slice(i + 1, close).find((t) => t.type === 'heading_open' && t.level === inner && t.tag !== 'h6');
      title?.attrJoin('class', HERO_TITLE);
      const isImage = (t) => t.type === 'image';
      const blank = (t) => t.type === 'softbreak' || (t.type === 'text' && !t.content.trim());
      let media = -1;
      for (let j = i + 1; j < close && media === -1; j++) {
        const kids = tokens[j + 1]?.children?.filter((c) => !blank(c));
        if (tokens[j].type === 'paragraph_open' && tokens[j].level === inner && kids?.length && kids.every(isImage)) media = j;
      }
      const moved = media === -1 ? [] : [html('<div class="md-hero-media">\n', inner), ...tokens.splice(media, 3), html('</div>\n', inner)];
      const end = closing(tokens, i);
      tokens.splice(end, 0, html('</div>\n', inner), ...moved);
      tokens.splice(i + 1, 0, html('<div class="md-hero-text">\n', inner));
    }
  };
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
  md.core.ruler.after('item_feet', 'qr_codes', qrCodes(look?.icons ?? 'outlined'));
  md.core.ruler.after('curly_attributes', 'hero_blocks', heroBlocks());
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
