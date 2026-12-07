// RGB → CMYK conversion of a PDF: Chrome only prints RGB. Ghostscript is included
// as WebAssembly, so nothing has to be installed; it only sees the files passed to
// it here. Text and shapes stay vector, images are kept lossless, page boxes are
// preserved.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import loadGhostscript from '@okathira/ghostpdl-wasm';
import { ROOT } from './brand.mjs';

const PROFILES = join(ROOT, 'profiles');

/**
 * CMYK profile: a bundled name (fogra39, fogra47, gracol) or the path of an .icc
 * file, relative to `baseDir`. Without `baseDir`, only the names are accepted.
 */
export function resolveProfile(ref, baseDir) {
  const names = readdirSync(PROFILES).filter((f) => f.endsWith('.icc')).map((f) => f.slice(0, -4));
  const file = names.includes(ref) ? join(PROFILES, `${ref}.icc`) : baseDir && resolve(baseDir, String(ref));
  if (!file || !existsSync(file)) {
    throw new Error(`Unknown iccProfile: ${ref} (available: ${names.join(', ')}${baseDir ? '; or the path of an .icc file' : ''})`);
  }
  const space = readFileSync(file).toString('latin1', 16, 20);
  if (space !== 'CMYK') throw new Error(`Not a CMYK profile: ${file} (color space: ${space.trim()})`);
  return file;
}

export async function toCmyk(pdf, profileFile) {
  const log = [];
  const gs = await loadGhostscript({ print: (s) => log.push(s), printErr: (s) => log.push(s) });
  gs.FS.writeFile('/rgb.pdf', pdf);
  gs.FS.writeFile('/profile.icc', readFileSync(profileFile));
  let code;
  try {
    code = gs.callMain([
      '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER',
      '--permit-file-read=/profile.icc',
      '-sDEVICE=pdfwrite',
      '-sColorConversionStrategy=CMYK',
      '-dProcessColorModel=/DeviceCMYK',
      '-sOutputICCProfile=/profile.icc',
      '-dRenderIntent=1', // relative colorimetric: the paper stays free of ink
      '-dBlackPtComp=1',
      '-dDownsampleColorImages=false',
      '-dAutoFilterColorImages=false',
      '-dColorImageFilter=/FlateEncode',
      '-sOutputFile=/cmyk.pdf',
      '/rgb.pdf',
    ]);
  } catch (e) {
    log.push(String(e?.message ?? e));
  }
  if (code !== 0) throw new Error(`CMYK conversion failed: ${log.join(' ').slice(0, 500) || `code ${code}`}`);
  return gs.FS.readFile('/cmyk.pdf');
}
