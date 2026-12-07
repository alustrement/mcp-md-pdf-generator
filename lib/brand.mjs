// Brand applied to documents and slides: a folder holding brand.json (identity,
// colors, fonts, images, look) and, optionally, doc.css, slides.css, print.css, editorial.md.
// It is loaded on every build, never at import time, so the MCP server can switch
// brands from one call to the next.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveLook } from './look.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_DIR = join(ROOT, 'brands/default');
const CONFIG_FILE = join(ROOT, 'config.local.json');
const SCHEMA = 1;

/**
 * Hosted builds (HTTP server): the Markdown comes from someone else, so it can use
 * neither the files of the machine nor the network. Set by mcp/jobs.mjs.
 */
export const ISOLATED = process.env.MD_PDF_ISOLATED === '1';

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`Invalid JSON: ${file} (${e.message})`);
  }
}

const expandPath = (path, baseDir) => resolve(baseDir, path.replace(/^~(?=$|\/)/, homedir()));

/**
 * Machine configuration (config.local.json, not versioned):
 * { "default": "name", "brands": { "name": "path to the folder" } }.
 * Environment variables complete it: MD_PDF_BRANDS_DIR, a folder of brand folders
 * named after them, and MD_PDF_BRAND, the default brand.
 */
function readConfig() {
  const config = existsSync(CONFIG_FILE) ? readJson(CONFIG_FILE) : {};
  const brands = { default: DEFAULT_DIR };
  for (const [name, path] of Object.entries(config.brands ?? {})) brands[name] = expandPath(path, ROOT);
  const root = process.env.MD_PDF_BRANDS_DIR;
  if (root) {
    const dir = expandPath(root, process.cwd());
    if (!existsSync(dir)) throw new Error(`Folder not found: ${dir} (MD_PDF_BRANDS_DIR)`);
    for (const name of readdirSync(dir).sort()) {
      if (existsSync(join(dir, name, 'brand.json'))) brands[name] = join(dir, name);
    }
  }
  return { fallback: process.env.MD_PDF_BRAND || config.default || 'default', brands };
}

/** Brands available by name, with their folder and which one is the default. */
export function listBrands() {
  const { brands, fallback } = readConfig();
  return Object.entries(brands).map(([name, dir]) => ({ name, dir, isDefault: name === fallback }));
}

/** Declared name, or path (contains a "/", or starts with . or ~). */
function brandDir(ref, baseDir) {
  const { brands } = readConfig();
  if (Object.hasOwn(brands, ref)) return brands[ref];
  if (!ISOLATED && /[/\\]|^[.~]/.test(ref)) return expandPath(ref, baseDir);
  throw new Error(`Unknown brand: ${ref} (available: ${Object.keys(brands).join(', ')}${ISOLATED ? '' : '; or a folder path'})`);
}

/** File declared by a brand: absolute path, throws when missing. */
function asset(dir, path) {
  const file = isAbsolute(path) ? path : join(dir, path);
  if (!existsSync(file)) throw new Error(`Brand file not found: ${file}`);
  return file;
}

function readBrandJson(dir) {
  const file = join(dir, 'brand.json');
  if (!existsSync(file)) throw new Error(`Brand not found: ${file}`);
  const raw = readJson(file);
  if (raw.schema !== SCHEMA) {
    throw new Error(`Unsupported brand format: ${file} ("schema": ${raw.schema ?? 'missing'}, expected: ${SCHEMA})`);
  }
  return raw;
}

function resolveFonts(fonts = {}, dir) {
  return Object.fromEntries(
    Object.entries(fonts).map(([role, font]) => {
      const files = Object.entries(font.files ?? {}).map(([path, variant]) => ({
        file: asset(dir, path),
        style: /italic/.test(variant) ? 'italic' : 'normal',
        weight: variant.replace('italic', '').trim() || '400',
      }));
      return [role, { files, stack: [`'${font.family}'`, font.fallback].filter(Boolean).join(', '), family: font.family }];
    })
  );
}

// What belongs to a person rather than to the company.
const PERSONAL = ['person', 'role', 'email', 'phone', 'linkedin'];

/**
 * Identity of a document: the frontmatter completes or replaces the brand's. When it
 * names someone else, nothing personal is kept from the brand, photo included; when it
 * names another company, nothing at all is. A document must never mix the details of
 * two people or two companies.
 */
function mergeIdentity(brand, given) {
  const { identity = {}, images = {} } = brand;
  if (given === undefined || given === null) return { identity, images };
  if (typeof given !== 'object' || Array.isArray(given)) throw new Error('Invalid identity: expected fields, such as { person: Jane Doe, email: jane@example.com }');
  for (const [key, value] of Object.entries(given)) {
    if (typeof value === 'number') throw new Error(`Invalid identity.${key}: put it in quotes, otherwise YAML reads a number (${value})`);
  }
  const differs = (key) => given[key] && identity[key] && String(given[key]).trim().toLowerCase() !== String(identity[key]).trim().toLowerCase();
  if (differs('company')) return { identity: given, images: {} };
  if (!differs('person')) return { identity: { ...identity, ...given }, images };
  const company = Object.fromEntries(Object.entries(identity).filter(([key]) => !PERSONAL.includes(key)));
  const { portrait, ...others } = images;
  return { identity: { ...company, ...given }, images: others };
}

/**
 * Loads a brand for a document. Priority: `ref` (--brand option, relative to the
 * current directory), `brand` in the frontmatter (`data`, relative to the .md),
 * default brand of config.local.json, neutral theme. Missing colors, fonts and look
 * options fall back to the neutral theme; identity never does. The frontmatter can
 * also change the identity and the look.
 */
export function loadBrand({ ref, data = {}, docDir } = {}) {
  const docRef = data.brand;
  let dir;
  if (ref) dir = brandDir(ref, process.cwd());
  else if (docRef) dir = brandDir(String(docRef), docDir ?? process.cwd());
  else dir = brandDir(readConfig().fallback, ROOT);

  const raw = readBrandJson(dir);
  const base = readBrandJson(DEFAULT_DIR);
  const { identity, images } = mergeIdentity(raw, data.identity);
  const optional = (name) => {
    const file = join(dir, name);
    return existsSync(file) ? readFileSync(file, 'utf8') : '';
  };
  return {
    dir,
    name: (raw.name ?? basename(dir)).toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    lang: raw.lang,
    identity,
    images: Object.fromEntries(Object.entries(images).map(([k, path]) => [k, asset(dir, path)])),
    look: resolveLook(base.look, raw.look, data.look),
    colors: { ...base.colors, ...raw.colors },
    fonts: { ...resolveFonts(base.fonts, DEFAULT_DIR), ...resolveFonts(raw.fonts, dir) },
    mermaid: raw.mermaid ?? {},
    formats: raw.formats ?? {},
    print: raw.print ?? {},
    css: Object.fromEntries(['doc', 'slides', 'print'].map((name) => [name, inlineUrls(optional(`${name}.css`), dir)])),
    editorial: optional('editorial.md').trim(),
  };
}

/** Localized text: accepts a string or an object such as { en, fr }. */
export const loc = (value, lang = 'en') =>
  value && typeof value === 'object' ? (value[lang] ?? value.en ?? Object.values(value)[0]) : value;

/** Output language: frontmatter `lang`, then the brand's, then English. */
export const outputLang = (data, brand) => ((data.lang ?? brand.lang) === 'fr' ? 'fr' : 'en');

/** Joins the parts that exist: "Name · Company", without a dangling separator. */
export const joinParts = (...parts) => parts.filter(Boolean).join(' · ');

/** Short signature, used in page footers. */
export const signature = ({ identity }) => joinParts(identity.person, identity.company);

/** Brand fonts embedded as base64: self-contained output, no network access. */
export function fontFaces(brand) {
  return Object.values(brand.fonts)
    .flatMap(({ family, files }) =>
      files.map(
        ({ file, weight, style }) =>
          `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};font-display:block;` +
          `src:url(${dataUri(file)}) format('${file.split('.').pop()}');}`
      )
    )
    .join('\n');
}

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Design tokens as CSS variables: --accent, --highlight…, --f-display, --f-body, --f-mono. */
export function tokens(brand) {
  const vars = [
    ...Object.entries(brand.colors).map(([k, v]) => `  --${kebab(k)}: ${v};`),
    ...Object.entries(brand.fonts).map(([role, { stack }]) => `  --f-${role}: ${stack};`),
  ];
  return `:root {\n${vars.join('\n')}\n}`;
}

/** Quoted CSS string (content property). */
export const cssStr = (s) => `"${String(s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s+/g, ' ')}"`;

const MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
};

/** File as a data URI (images, fonts) for self-contained output. */
export function dataUri(file) {
  const mime = MIME[file.split('.').pop().toLowerCase()];
  if (!mime) throw new Error(`Unsupported file type: ${file}`);
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`;
}

/** url(background.svg) in a brand stylesheet: file relative to its folder, embedded. */
function inlineUrls(css, dir) {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (whole, _, path) =>
    /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(path) ? whole : `url("${dataUri(asset(dir, path.trim()))}")`
  );
}

// Documented variables: when a brand lacks one, it is dropped instead of being
// printed as is.
const KNOWN_VARS = [...PERSONAL, 'company', 'website', 'tagline', 'location', 'portrait', 'logo'];

/**
 * Variables available in Markdown: every field of `identity` ({{person}},
 * {{email}}…) and of `images` ({{portrait}}, {{logo}}: file path, for ![](…), or
 * the image itself in hosted builds).
 * {{person|Jane Doe}} gives a value to use when the brand has none. Otherwise, a
 * line made only of a missing variable (bullet, image) is removed. Code is left
 * untouched, so `{{email}}` can still be displayed.
 */
export function expandBrand(src, brand, lang = 'en') {
  const values = Object.fromEntries(Object.entries(brand.images).map(([k, file]) => [k, ISOLATED ? dataUri(file) : file]));
  for (const [k, v] of Object.entries(brand.identity)) values[k] = loc(v, lang);
  const missing = new Set();
  const isMissing = (key) => !values[key] && (KNOWN_VARS.includes(key) || Object.hasOwn(values, key));

  const replaceOutsideCode = (text, re, fn) => {
    const code = codeRanges(text);
    return text.replace(re, (whole, key, fallback, at) =>
      code.some(([s, e]) => s <= at && at < e) ? whole : fn(whole, key, fallback)
    );
  };

  const lone = /^[ \t]*(?:(?:[-*+]|\d+\.)[ \t]+)?(?:!\[[^\]\n]*\]\()?\{\{[ \t]*(\w+)[ \t]*(\|[^}\n]*)?\}\}\)?(?:\{[^}\n]*\})?[ \t]*(?:\n|$)/gm;
  const pruned = replaceOutsideCode(src, lone, (whole, key, fallback) => {
    if (fallback || !isMissing(key)) return whole;
    missing.add(key);
    return '';
  });
  const out = replaceOutsideCode(pruned, /\{\{\s*(\w+)\s*(\|[^}\n]*)?\}\}/g, (whole, key, fallback) => {
    if (fallback && !values[key]) return fallback.slice(1).trim();
    if (isMissing(key)) {
      missing.add(key);
      return '';
    }
    return Object.hasOwn(values, key) ? values[key] : whole;
  });
  if (missing.size) {
    console.warn(`⚠ Missing from brand "${brand.name}": ${[...missing].map((k) => `{{${k}}}`).join(', ')}`);
  }
  return out;
}

/** [start, end[ ranges of code blocks (``` or ~~~) and inline code. */
export function codeRanges(src) {
  const ranges = [];
  for (const re of [/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[ \t]*$/gm, /`[^`\n]+`/g]) {
    for (const m of src.matchAll(re)) ranges.push([m.index, m.index + m[0].length]);
  }
  return ranges;
}

export function formatDate(value, lang = 'en') {
  if (!value) value = new Date();
  if (typeof value === 'string' && !/^\d{4}-\d{2}-\d{2}/.test(value)) return value;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}
