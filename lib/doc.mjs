// Markdown → paginated document in a brand's look (PDF, plus optional self-contained HTML).
// Cover page and table of contents come from the frontmatter; printed by Chrome
// with CSS headers and footers (@page). The contents are numbered in two passes:
// the first finds the page of each heading in the PDF, the second writes it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import anchor from 'markdown-it-anchor';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { resolveFormat } from './formats.mjs';
import { readSource } from './frontmatter.mjs';
import { lookCss } from './look.mjs';
import { HERO_TITLE, createMd, esc } from './markdown.mjs';
import { renderMermaid } from './mermaid.mjs';
import { launch } from './browser.mjs';
import { ISOLATED, ROOT, cssStr, dataUri, expandBrand, fontFaces, formatDate, joinParts, loadBrand, loc, outputLang, signature, tokens } from './brand.mjs';

const LABELS = {
  fr: {
    toc: 'Sommaire',
    client: 'Client',
    date: 'Date',
    reference: 'Référence',
    version: 'Version',
    author: 'Rédigé par',
    confidential: 'Confidentiel',
    contact: 'Contact',
  },
  en: {
    toc: 'Contents',
    client: 'Client',
    date: 'Date',
    reference: 'Reference',
    version: 'Version',
    author: 'Prepared by',
    confidential: 'Confidential',
    contact: 'Contact',
  },
};

const slugify = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'section';
const pad = (n) => String(n).padStart(2, '0');
const MARK = (k) => `HDM${k}X`;

/** Parses the Markdown, numbers the headings, prepares the table of contents. */
export function parseBody(md, content, data, look) {
  const env = {};
  const toks = md.parse(content, env);
  const Token = toks[0]?.constructor;
  const level = (t) => Number(t.tag.slice(1));

  // Without a frontmatter title, the first # of the file becomes the document title.
  let title = data.title;
  const first = toks.findIndex((t) => t.type === 'heading_open');
  if (!title && first !== -1 && toks[first].tag === 'h1' && toks.slice(0, first).every((t) => t.type === 'html_block')) {
    title = toks[first + 1].content;
    toks.splice(first, 3);
  }

  // Headings are shifted up so that the highest level in use is the chapter (h1).
  // h6 stays reserved for eyebrows; the title of a hero block is not part of the outline.
  const hero = new Set();
  toks.forEach((t, i) => {
    if (t.type === 'heading_open' && t.attrGet('class')?.split(' ').includes(HERO_TITLE)) hero.add(t).add(toks[i + 2]);
  });
  const used = toks.filter((t) => t.type === 'heading_open' && t.tag !== 'h6' && !hero.has(t)).map(level);
  const shift = used.length ? Math.min(...used) - 1 : 0;
  if (shift) {
    for (const t of toks) {
      if ((t.type === 'heading_open' || t.type === 'heading_close') && t.tag !== 'h6' && !hero.has(t)) t.tag = `h${level(t) - shift}`;
    }
  }

  const numbered = data.numbered !== false;
  const tocDepth = Number(data.tocDepth ?? 2);
  const headings = [];
  const counters = [0, 0];
  let chapters = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.type !== 'heading_open' || t.tag === 'h6' || hero.has(t)) continue;
    const lvl = level(t);
    const inline = toks[i + 1];
    let label = '';
    if (lvl === 1) {
      counters[0]++;
      counters[1] = 0;
      label = look.numbers === 'padded' ? pad(counters[0]) : String(counters[0]);
    } else if (lvl === 2) {
      counters[1]++;
      label = counters[0] ? `${counters[0]}.${counters[1]}` : String(counters[1]);
    }
    if (lvl <= tocDepth) {
      const k = headings.length;
      headings.push({ lvl, id: t.attrGet('id'), label: numbered ? label : '', html: md.renderer.renderInline(inline.children, md.options, env), k });
      const marker = new Token('html_inline', '', 0);
      marker.content = `<span class="md-pm">${MARK(k)}</span>`;
      inline.children.unshift(marker);
    }
    if (numbered && label) {
      const num = new Token('html_inline', '', 0);
      num.content = `<span class="md-num">${label}</span>`;
      inline.children.unshift(num);
    }

    // One chapter per page (chapterBreak option): break before the h1, or before its eyebrow.
    if (lvl === 1 && data.chapterBreak && chapters++ > 0) {
      const at = i >= 3 && toks[i - 3].type === 'heading_open' && toks[i - 3].tag === 'h6' ? i - 3 : i;
      const br = new Token('html_block', '', 0);
      br.content = '<div class="pagebreak"></div>\n';
      toks.splice(at, 0, br);
      i++;
    }
  }

  return { title, headings, html: md.renderer.render(toks, md.options, env) };
}

function cover(data, ctx) {
  const { lang, t, md, brand } = ctx;
  const { person, company, tagline, website } = brand.identity;
  const sub = joinParts(company, loc(tagline, lang));
  const sign = [person && `<b>${esc(person)}</b>`, company && esc(company)].filter(Boolean).join(' · ');
  const meta = [
    [t.client, data.client],
    [t.date, formatDate(data.date, lang)],
    [t.reference, data.reference],
    [t.version, data.version],
    [t.author, data.author ?? person],
    ...Object.entries(data.meta ?? {}),
  ].filter(([, v]) => v !== undefined && v !== null && v !== '');
  const logo = data.clientLogo && !ISOLATED ? resolve(ctx.baseDir, data.clientLogo) : null;

  return `<section class="cover">
  <div class="cover-decor"></div>
  <header class="cover-brand">
    ${brand.images.logo ? `<img class="brand-logo" src="${dataUri(brand.images.logo)}" alt="${esc(company ?? person)}">` : ''}
    ${person ? `<span class="brand-name">${esc(person)}</span>` : ''}
    ${sub ? `<span class="brand-sub">${esc(sub)}</span>` : ''}
  </header>
  ${data.confidential ? `<span class="cover-conf">${t.confidential}</span>` : ''}
  <div class="cover-main">
    ${data.eyebrow ? `<p class="eb">${md.renderInline(String(data.eyebrow))}</p>` : ''}
    <h1 class="cover-title">${md.renderInline(String(ctx.title))}</h1>
    ${data.subtitle ? `<p class="cover-sub">${md.renderInline(String(data.subtitle))}</p>` : ''}
    ${logo && existsSync(logo) ? `<img class="cover-logo" src="${dataUri(logo)}" alt="">` : ''}
    <dl class="cover-meta">${meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${md.renderInline(String(v))}</dd></div>`).join('')}</dl>
  </div>
  ${sign || website ? `<footer class="cover-band"><span>${sign}</span>${website ? `<span class="dot">${esc(website)}</span>` : ''}</footer>` : ''}
</section>`;
}

function toc(headings, t) {
  if (!headings.length) return '';
  const items = headings
    .map(
      (h) =>
        `<li class="toc-l${h.lvl}"><a href="#${esc(h.id)}">${h.label ? `<span class="toc-n">${h.label}</span>` : ''}` +
        `<span class="toc-t">${h.html}</span><span class="toc-p" data-k="${h.k}">00</span></a></li>`
    )
    .join('\n');
  return `<nav class="toc"><h1 class="toc-title">${t.toc}</h1><ol>\n${items}\n</ol></nav>`;
}

function contact({ lang, t, brand }) {
  const { person, role, company, tagline, email, phone, website, linkedin } = brand.identity;
  const sub = joinParts(loc(role, lang), company, loc(tagline, lang));
  const links = [email, phone, website, linkedin].filter(Boolean);
  if (!person && !sub && !links.length) {
    console.warn(`⚠ Contact card skipped: brand "${brand.name}" has no identity.`);
    return '';
  }
  return `<section class="contact">
  ${brand.images.portrait ? `<img src="${dataUri(brand.images.portrait)}" alt="">` : ''}
  <div>
    <p class="eb">${t.contact}</p>
    ${person ? `<p class="contact-name">${esc(person)}</p>` : ''}
    ${sub ? `<p>${esc(sub)}</p>` : ''}
    ${links.length ? `<p class="contact-links">${links.map((l) => `<span>${esc(l)}</span>`).join('')}</p>` : ''}
  </div>
</section>`;
}

function pageCss(data, ctx) {
  const { brand, format } = ctx;
  const c = brand.colors;
  // Pages smaller than A4 get smaller text and margins; --page-w and --page-h are
  // expressed in the scaled units of the content.
  const zoom = Math.max(0.6, Math.min(1, Math.sqrt(Math.min(format.width, format.height) / 210)));
  const mm = (v) => `${+(v * zoom).toFixed(3)}mm`;
  const head = data.header ?? data.shortTitle ?? ctx.titleText;
  const right = data.headerRight ?? data.client ?? brand.identity.company;
  const foot = joinParts(signature(brand), data.confidential && ctx.t.confidential);
  const box = `font-family:${brand.fonts.body.stack};font-size:${+(7.5 * zoom).toFixed(3)}pt;color:${c.muted};`;
  return `:root { --page-w: ${format.width / zoom}mm; --page-h: ${format.height / zoom}mm; }
${zoom < 1 ? `body { zoom: ${zoom}; }` : ''}
@page {
  size: ${format.width}mm ${format.height}mm;
  margin: ${mm(24)} ${mm(20)} ${mm(22)};
  @top-left { content: ${cssStr(head)}; ${box} vertical-align: bottom; padding-bottom: ${mm(5)}; }
  @top-right { content: ${cssStr(right)}; ${box} vertical-align: bottom; padding-bottom: ${mm(5)}; }
  @bottom-left { content: ${cssStr(foot)}; ${box} vertical-align: top; padding-top: ${mm(5)}; }
  @bottom-right { content: counter(page) " / " counter(pages); ${box} color:${c.accent}; font-weight:600; vertical-align: top; padding-top: ${mm(5)}; }
}
@page cover {
  margin: 0;
  @top-left { content: none; } @top-right { content: none; }
  @bottom-left { content: none; } @bottom-right { content: none; }
}`;
}

/** Page of each heading marker in the PDF (1 = cover page). */
async function markerPages(pdf) {
  const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0, disableFontFace: true });
  const doc = await task.promise;
  const pages = {};
  for (let p = 1; p <= doc.numPages; p++) {
    const text = (await (await doc.getPage(p)).getTextContent()).items.map((i) => i.str).join('');
    for (const m of text.matchAll(/HDM(\d+)X/g)) pages[m[1]] ??= p;
  }
  await task.destroy();
  return pages;
}

export async function buildDoc(input, { out, html: htmlOut, brand: ref } = {}) {
  const file = resolve(input);
  const baseDir = dirname(file);
  const { data, content } = readSource(file);
  const brand = loadBrand({ ref, data, docDir: baseDir });
  const format = resolveFormat(data, brand, 'a4');
  if (format.print) throw new Error(`"${format.name}" is a print format: build this file with "print"`);
  const lang = outputLang(data, brand);
  const t = LABELS[lang];
  const md = createMd(lang, baseDir, brand.look).use(anchor, { slugify, tabIndex: false });

  const browser = await launch();
  try {
    let src = expandBrand(content, brand, lang).replace(/^[ \t]*(?:<!--\s*pagebreak\s*-->|\\newpage)[ \t]*$/gim, '<div class="pagebreak"></div>');
    src = await renderMermaid(src, browser, brand);
    const body = parseBody(md, src, data, brand.look);
    const title = body.title ?? 'Document';
    const titleText = md.renderInline(String(title)).replace(/<[^>]+>/g, '');
    const ctx = { lang, t, md, baseDir, title, titleText, brand, format };

    const showCover = data.cover !== false;
    const showToc = data.toc ?? body.headings.filter((h) => h.lvl === 1).length >= 3;
    const css = [fontFaces(brand), tokens(brand), readFileSync(join(ROOT, 'themes/doc.css'), 'utf8'), lookCss(brand.look, 'doc'), pageCss(data, ctx), brand.css.doc].join('\n');
    const author = data.author ?? brand.identity.person;
    const classes = [showCover ? 'has-cover' : '', data.class ?? ''].filter(Boolean).join(' ');

    const contactHtml = data.contact ? contact(ctx) : '';
    const render = (pages) => {
      let html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${esc(titleText)}</title>
${author ? `<meta name="author" content="${esc(author)}">` : ''}
<style>${css}</style>
</head>
<body class="${classes}">
${showCover ? cover(data, ctx) : `<header class="doc-head">${data.eyebrow ? `<p class="eb">${md.renderInline(String(data.eyebrow))}</p>` : ''}<h1 class="doc-title">${md.renderInline(String(title))}</h1>${data.subtitle ? `<p class="doc-sub">${md.renderInline(String(data.subtitle))}</p>` : ''}</header>`}
${showToc ? toc(body.headings, t) : ''}
<main>
${body.html}
${contactHtml}
</main>
</body>
</html>`;
      if (pages) {
        html = html
          .replace(/<span class="toc-p" data-k="(\d+)">00<\/span>/g, (_, k) => `<span class="toc-p">${pages[k] ?? ''}</span>`)
          .replace(/<span class="md-pm">HDM\d+X<\/span>/g, '');
      }
      return html;
    };

    const page = await browser.newPage();
    const print = async (html) => {
      await page.setContent(html, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      return page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
    };

    let finalHtml = render(null);
    let pdf = await print(finalHtml);
    finalHtml = render(showToc ? await markerPages(pdf) : {});
    pdf = await print(finalHtml);

    const pdfPath = out ? resolve(out) : file.replace(/\.(md|markdown)$/i, '') + '.pdf';
    writeFileSync(pdfPath, pdf);
    const written = [pdfPath];
    if (htmlOut) {
      const htmlPath = pdfPath.replace(/\.pdf$/i, '') + '.html';
      writeFileSync(htmlPath, finalHtml);
      written.push(htmlPath);
    }
    return written;
  } finally {
    await browser.close();
  }
}
