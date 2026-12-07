// Markdown (Marp syntax) → slide deck: navigable HTML and PDF. The Marp theme is
// named after the brand and assembled on every build (brand fonts and colors +
// themes/slides.css + the brand's slides.css); default directives (theme,
// pagination, footer) are added to the frontmatter when absent.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { marpCli } from '@marp-team/marp-cli';
import { ISOLATED, ROOT, cssStr, expandBrand, fontFaces, loadBrand, outputLang, signature, tokens } from './brand.mjs';
import { lookCss } from './look.mjs';
import { hasMermaid, renderMermaid } from './mermaid.mjs';
import { launch, marpChromePath } from './browser.mjs';
import { readSource, writeSource } from './frontmatter.mjs';

const FORMATS = ['pdf', 'html'];

/** Website at the bottom of the title slide; without one, the dot before it disappears. */
const coverSite = ({ identity: { website } }) =>
  website ? `section.cover footer::after { content: ${cssStr(website)}; }` : 'section.cover footer::before { display: none; }';

function writeTheme(brand, dir) {
  const path = join(dir, 'theme.css');
  const base = readFileSync(join(ROOT, 'themes/slides.css'), 'utf8');
  writeFileSync(path, [`/* @theme ${brand.name} */`, fontFaces(brand), tokens(brand), base, lookCss(brand.look, 'slides'), coverSite(brand), brand.css.slides].join('\n'));
  return path;
}

export async function buildSlides(input, { out, formats = ['pdf', 'html'], notes = false, brand: ref } = {}) {
  const bad = formats.filter((f) => !FORMATS.includes(f));
  if (bad.length) throw new Error(`Unknown format: ${bad.join(', ')} (expected: ${FORMATS.join(', ')})`);

  const file = resolve(input);
  const { data: all, content } = readSource(file);
  const brand = loadBrand({ ref, data: all, docDir: dirname(file) });
  const { brand: _brand, identity: _identity, look: _look, ...data } = all; // not for Marp
  const lang = outputLang(data, brand);
  const front = { theme: brand.name, paginate: true, footer: signature(brand), author: brand.identity.person ?? '', lang, ...data };

  let body = expandBrand(content, brand, lang);
  if (hasMermaid(body)) {
    const browser = await launch();
    try {
      body = await renderMermaid(body, browser, brand);
    } finally {
      await browser.close();
    }
  }

  // Intermediate file next to the source: relative image paths stay valid.
  const tmp = join(dirname(file), `.${basename(file)}.build.md`);
  const base = out ? resolve(out).replace(/\.(pdf|html)$/i, '') : file.replace(/\.(md|markdown)$/i, '');

  const themeDir = mkdtempSync(join(tmpdir(), 'theme-'));
  const written = [];
  // Read by the engine, which Marp loads by itself.
  process.env.MD_PDF_LANG = lang;
  process.env.MD_PDF_LOOK = JSON.stringify(brand.look);
  try {
    writeFileSync(tmp, writeSource(body, front));
    const theme = writeTheme(brand, themeDir);
    for (const fmt of formats) {
      const target = `${base}.${fmt}`;
      const args = [
        tmp,
        '-o', target,
        '--engine', join(ROOT, 'lib/marp-engine.mjs'),
        '--theme-set', theme,
        '--html',
        ...(ISOLATED ? [] : ['--allow-local-files']),
        '--no-stdin',
        '--browser-path', await marpChromePath(),
      ];
      if (fmt === 'pdf') args.push('--pdf-outlines', ...(notes ? ['--pdf-notes'] : []));
      if (fmt === 'html') args.push('--bespoke.progress');
      const code = await marpCli(args);
      if (code !== 0) throw new Error(`${fmt.toUpperCase()} build failed (code ${code})`);
      written.push(target);
    }
  } finally {
    rmSync(tmp, { force: true });
    rmSync(themeDir, { recursive: true, force: true });
  }
  return written;
}
