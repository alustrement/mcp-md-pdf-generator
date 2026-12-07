// Page formats, in millimetres: built-in, declared by a brand ("formats" in
// brand.json) or written directly in the frontmatter.
import { ISOLATED } from './brand.mjs';
import { resolveProfile } from './cmyk.mjs';

/** `print: true`: full-page faces without headers or contents, built by `print` only. */
const FORMATS = {
  a4: { size: [210, 297] },
  a5: { size: [148, 210] },
  letter: { size: [215.9, 279.4] },
  'business-card': { size: [85, 55], safe: 3, print: true },
  'flyer-a4': { size: [210, 297], safe: 5, print: true },
  'flyer-a5': { size: [148, 210], safe: 5, print: true },
};

/** Formats available with a brand; its own definitions replace the built-in ones. */
export const formatNames = (brand) => Object.keys({ ...FORMATS, ...brand?.formats });

const clamp = (min, value, max) => Math.min(max, Math.max(min, value));

function number(value, name, min, max) {
  if (typeof value !== 'number' || !(value >= min && value <= max)) {
    throw new Error(`Invalid ${name}: ${JSON.stringify(value)} (expected: a number from ${min} to ${max})`);
  }
  return value;
}

/** Format of a document: `format` is a name or { size: [width, height], … }. */
export function resolveFormat(data, brand, fallback) {
  const ref = data.format ?? fallback;
  const all = { ...FORMATS, ...brand.formats };
  const available = `available: ${Object.keys(all).join(', ')}; or { size: [width, height] } in mm`;
  if (!ref) throw new Error(`Missing "format" in the frontmatter (${available})`);

  const named = typeof ref !== 'object';
  const key = String(ref).toLowerCase();
  if (named && !Object.hasOwn(all, key)) throw new Error(`Unknown format: ${ref} (${available})`);
  const def = named ? all[key] : ref;
  if (!Array.isArray(def.size) || def.size.length !== 2) {
    throw new Error(`Invalid format size: ${JSON.stringify(def.size)} (expected: [width, height] in mm)`);
  }
  let [width, height] = def.size.map((v) => number(v, 'format size', 20, 2000));

  const orientation = data.orientation ?? def.orientation;
  if (orientation && !['portrait', 'landscape'].includes(orientation)) {
    throw new Error(`Invalid orientation: ${orientation} (expected: portrait, landscape)`);
  }
  if (orientation && (orientation === 'landscape') !== width > height) [width, height] = [height, width];

  const short = Math.min(width, height);
  const safe = number(data.safe ?? def.safe ?? 3, 'safe', 0, short / 3);
  return {
    name: named ? key : 'custom',
    print: !!def.print,
    width,
    height,
    /** Area, inside the trim edge, that text must stay out of. */
    safe,
    /** Distance from the trim edge to the content. */
    margin: number(data.margin ?? def.margin ?? clamp(safe, short / 10, 15), 'margin', safe, short / 3),
    /** Body text size in points: 7 on a business card, 11 on A4. */
    text: number(data.text ?? def.text ?? Math.round(clamp(6.5, 5.6 + short * 0.0258, 12) * 10) / 10, 'text', 4, 72),
  };
}

/**
 * Print settings: bleed, crop marks, color mode, files to produce. The frontmatter
 * comes first, then `print` in brand.json (what the usual print shop asks for).
 */
export function resolvePrint(data, brand, baseDir) {
  const setting = (key, fallback) => data[key] ?? brand.print[key] ?? fallback;
  const outputs = [data.outputs ?? ['final', 'printer']].flat();
  const bad = outputs.filter((o) => !['final', 'printer'].includes(o));
  if (bad.length || !outputs.length) throw new Error(`Invalid outputs: ${bad.join(', ') || 'empty'} (expected: final, printer)`);
  const colorMode = String(setting('colorMode', 'rgb')).toLowerCase();
  if (!['rgb', 'cmyk'].includes(colorMode)) throw new Error(`Invalid colorMode: ${colorMode} (expected: rgb, cmyk)`);
  return {
    bleed: number(setting('bleed', 3), 'bleed', 0, 20),
    cropMarks: setting('cropMarks') === true,
    outputs: [...new Set(outputs)],
    /** CMYK profile of the printer file, or null to keep it in RGB. */
    profile: colorMode === 'cmyk' ? resolveProfile(setting('iccProfile', 'fogra39'), data.iccProfile ? (ISOLATED ? undefined : baseDir) : brand.dir) : null,
  };
}
