#!/usr/bin/env node
// mcp-md-pdf-generator doc <file.md>            → A4 PDF document (cover page, contents, headers)
// mcp-md-pdf-generator slides <file.md>         → 16:9 HTML + PDF slide deck (Marp)
// mcp-md-pdf-generator preview <file.pdf>       → pages as one PNG image, to check a layout
// mcp-md-pdf-generator new <template> <file.md> → copies a starter template
// mcp-md-pdf-generator guide                   → syntax and the brand's editorial guidelines
// mcp-md-pdf-generator brands                   → available brands and their folder
// mcp-md-pdf-generator mcp                      → MCP server over stdio
// mcp-md-pdf-generator serve                    → MCP server over HTTP
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, listBrands, loadBrand } from '../lib/brand.mjs';

const TEMPLATES = readdirSync(join(ROOT, 'templates')).map((f) => f.replace(/\.md$/, ''));

const USAGE = `Usage:
  mcp-md-pdf-generator doc <file.md> [-o output.pdf] [--brand brand] [--html]
  mcp-md-pdf-generator slides <file.md> [-o output.pdf] [--brand brand] [--format pdf,html] [--notes]
  mcp-md-pdf-generator preview <file.pdf> [-o output.png] [--pages 2-3] [--dpi 50] [--cols 4]
  mcp-md-pdf-generator new ${TEMPLATES.join('|')} <file.md>
  mcp-md-pdf-generator guide [--brand brand]
  mcp-md-pdf-generator brands
  mcp-md-pdf-generator mcp      MCP server over stdio, for a client on this machine
  mcp-md-pdf-generator serve    MCP server over HTTP, set up with MD_PDF_* variables (see the README)

Options:
  -o, --out      Output file (default: next to the .md, same name)
  -b, --brand    Brand: name declared in config.local.json, or path to a folder
                 (default: "brand:" in the frontmatter, then the default brand)
      --html     doc: also write a self-contained HTML version
  -f, --format   slides: comma-separated formats (default: pdf,html)
      --notes    slides: add speaker notes to the PDF
      --pages    preview: a page (2) or a range (2-5); all of them by default, 48 at most
      --dpi      preview: resolution (default: 50)
      --cols     preview: pages per row (default: 4)
  -h, --help     This help`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' },
    brand: { type: 'string', short: 'b' },
    html: { type: 'boolean' },
    format: { type: 'string', short: 'f' },
    notes: { type: 'boolean' },
    pages: { type: 'string' },
    dpi: { type: 'string', default: '50' },
    cols: { type: 'string', default: '4' },
    help: { type: 'boolean', short: 'h' },
  },
});

const [cmd, ...rest] = positionals;

async function main() {
  if (values.help || !cmd) return console.log(USAGE);

  if (cmd === 'mcp') return import('../mcp/server.mjs');
  if (cmd === 'serve') return (await import('../mcp/http.mjs')).serve();

  if (cmd === 'brands') {
    for (const { name, dir, isDefault } of listBrands()) console.log(`${isDefault ? '*' : ' '} ${name}\t${dir}`);
    return;
  }

  if (cmd === 'new') {
    const [kind, target] = rest;
    if (!TEMPLATES.includes(kind) || !target) throw new Error(USAGE);
    const dest = resolve(target);
    if (existsSync(dest)) throw new Error(`File already exists: ${dest}`);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(ROOT, 'templates', `${kind}.md`), dest);
    return console.log(`✓ ${dest}`);
  }

  if (cmd === 'guide') {
    const { editorial } = loadBrand({ ref: values.brand });
    return console.log([readFileSync(join(ROOT, 'docs/syntax.md'), 'utf8'), editorial].filter(Boolean).join('\n\n'));
  }

  const input = rest[0];
  if (!input || !existsSync(input)) throw new Error(input ? `File not found: ${input}` : USAGE);
  if (values.out) mkdirSync(dirname(resolve(values.out)), { recursive: true });

  let written;
  if (cmd === 'doc') {
    const { buildDoc } = await import('../lib/doc.mjs');
    written = await buildDoc(input, { out: values.out, html: values.html, brand: values.brand });
  } else if (cmd === 'slides') {
    const { buildSlides } = await import('../lib/slides.mjs');
    const formats = (values.format ?? 'pdf,html').split(',').map((f) => f.trim().toLowerCase());
    written = await buildSlides(input, { out: values.out, formats, notes: values.notes, brand: values.brand });
  } else if (cmd === 'preview') {
    const range = values.pages?.match(/^([1-9]\d*)(?:-([1-9]\d*))?$/);
    const first = Number(range?.[1] ?? 1);
    const last = range ? Number(range[2] ?? first) : undefined;
    const [dpi, cols] = [Number(values.dpi), Number(values.cols)];
    if ((values.pages && !range) || last < first) throw new Error(`Invalid --pages: ${values.pages} (expected: 2 or 2-5)`);
    if (!(dpi >= 10 && dpi <= 600)) throw new Error(`Invalid --dpi: ${values.dpi} (expected: 10 to 600)`);
    if (!(Number.isInteger(cols) && cols > 0)) throw new Error(`Invalid --cols: ${values.cols}`);
    const { contactSheet } = await import('../lib/preview.mjs');
    const { png } = await contactSheet(input, { dpi, cols, first, last });
    const out = values.out ?? input.replace(/\.pdf$/i, '') + '.png';
    writeFileSync(out, png);
    written = [out];
  } else {
    throw new Error(USAGE);
  }
  for (const f of written) console.log(`✓ ${f}`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
