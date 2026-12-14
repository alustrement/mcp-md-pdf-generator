// Pictograms: `:name:` in the text, any symbol of Google's Material Symbols
// (https://fonts.google.com/icons), in the style of the brand (look.icons) and the
// color of the text around them. `:name-fill:` gives the filled version. At the start
// of a kpis, steps or cards item, the stylesheets turn it into a round badge.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const DIR = dirname(createRequire(import.meta.url).resolve('@material-symbols/svg-400/package.json'));
const cache = new Map();

/** Path data of a symbol, or undefined when it does not exist. `style`: outlined, rounded or sharp. */
export function iconPaths(name, style) {
  const key = `${style}/${name}`;
  if (!cache.has(key)) {
    const file = join(DIR, style, `${name}.svg`);
    const svg = /^[a-z0-9_]+(-fill)?$/.test(name) && existsSync(file) ? readFileSync(file, 'utf8') : '';
    cache.set(key, svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)?.[1]);
  }
  return cache.get(key);
}

export const iconSvg = (name, paths) =>
  `<span class="md-icon md-icon-${name}" aria-hidden="true"><svg viewBox="0 -960 960 960" fill="currentColor">${paths}</svg></span>`;

/**
 * markdown-it plugin: `:name:` becomes a pictogram when Material Symbols has it; any
 * other `:word:` stays as written (and Marp's emoji shortcodes keep working).
 */
export function icons(md, style = 'outlined') {
  md.inline.ruler.before('emphasis', 'md_icon', (state, silent) => {
    const { pos, src } = state;
    if (src.charCodeAt(pos) !== 0x3a /* : */) return false;
    // Not in the middle of a word or a time ("10:30:").
    if (pos > 0 && /[\w:]/.test(src[pos - 1])) return false;
    const [whole, name] = src.slice(pos).match(/^:([a-z0-9_]+(?:-fill)?):/) ?? [];
    const paths = name && iconPaths(name, style);
    if (!paths) return false;
    if (!silent) state.push('md_icon', '', 0).meta = { name, paths };
    state.pos += whole.length;
    return true;
  });
  md.renderer.rules.md_icon = (tokens, idx) => iconSvg(tokens[idx].meta.name, tokens[idx].meta.paths);

  // "- :shield: **Title** text": the pictogram moves into the bold title, which stays the
  // first element of the item (the blocks' stylesheets rely on it).
  md.core.ruler.after('inline', 'md_icon_title', ({ tokens }) => {
    for (const t of tokens) {
      const c = t.children;
      if (t.type !== 'inline' || c?.[0]?.type !== 'md_icon') continue;
      const next = c[1]?.type === 'text' && c[1].content.trim() === '' ? 2 : 1;
      if (c[next]?.type === 'strong_open') c.splice(0, next + 1, c[next], c[0]);
    }
  });
}
