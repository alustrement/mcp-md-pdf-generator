// ```mermaid diagrams pre-rendered to SVG in the brand colors, before the
// Markdown conversion: same output in PDF, HTML and slides, with no script in
// the final document.
import { createRequire } from 'node:module';
import { codeRanges, fontFaces } from './brand.mjs';

const require = createRequire(import.meta.url);
const FENCE = /^```mermaid[^\n]*\n([\s\S]*?)^```[ \t]*$/gm;

/** Mermaid settings derived from the colors; `mermaid` in brand.json has the last word. */
const config = ({ colors: c, fonts, mermaid }) => ({
  startOnLoad: false,
  theme: 'base',
  securityLevel: 'strict',
  fontFamily: fonts.body.stack,
  themeVariables: {
    fontFamily: fonts.body.stack,
    fontSize: '16px',
    background: c.card,
    primaryColor: c.tint,
    primaryBorderColor: c.accent,
    primaryTextColor: c.ink,
    secondaryColor: c.highlightTint,
    secondaryBorderColor: c.highlight,
    secondaryTextColor: c.ink,
    tertiaryColor: c.surface,
    tertiaryBorderColor: c.line,
    tertiaryTextColor: c.ink,
    lineColor: c.accent,
    textColor: c.ink,
    mainBkg: c.tint,
    nodeBorder: c.accent,
    clusterBkg: c.surface,
    clusterBorder: c.line,
    titleColor: c.ink,
    edgeLabelBackground: c.card,
    actorBkg: c.tint,
    actorBorder: c.accent,
    signalColor: c.ink,
    noteBkgColor: c.highlightTint,
    noteBorderColor: c.highlight,
    pie1: c.accent,
    pie2: c.highlight,
    pie3: c.accentSoft,
    pie4: c.band,
    pie5: c.highlightTint,
    pie6: c.muted,
    pieStrokeColor: c.card,
    pieOuterStrokeColor: c.line,
    git0: c.accent,
    git1: c.highlight,
    cScale0: c.accent,
    cScale1: c.highlight,
    cScale2: c.accentSoft,
    ...mermaid,
  },
  flowchart: { curve: 'basis', padding: 12, nodeSpacing: 36, rankSpacing: 44, htmlLabels: true },
  gantt: { barHeight: 22, fontSize: 13 },
});

/** Mermaid blocks to draw, except examples quoted in another code block (````markdown). */
function mermaidBlocks(src) {
  const code = codeRanges(src);
  return [...src.matchAll(FENCE)].filter((b) => !code.some(([s, e]) => s < b.index && b.index < e));
}

export const hasMermaid = (src) => mermaidBlocks(src).length > 0;

/** Replaces each mermaid block with an SVG figure (HTML on a single line). */
export async function renderMermaid(src, browser, brand) {
  const blocks = mermaidBlocks(src);
  if (!blocks.length) return src;

  const page = await browser.newPage();
  try {
    await page.setContent(`<!doctype html><html><head><style>${fontFaces(brand)}</style></head><body></body></html>`);
    await page.addScriptTag({ path: require.resolve('mermaid/dist/mermaid.min.js') });
    await page.evaluate(() => document.fonts.ready);
    const svgs = await page.evaluate(
      async (codes, config) => {
        window.mermaid.initialize(config);
        const out = [];
        for (let i = 0; i < codes.length; i++) {
          try {
            const { svg } = await window.mermaid.render(`md-mermaid-${i}`, codes[i]);
            out.push({ svg });
          } catch (e) {
            out.push({ error: String(e?.message ?? e) });
          }
        }
        return out;
      },
      blocks.map((b) => b[1]),
      config(brand)
    );

    let out = '';
    let last = 0;
    blocks.forEach((b, i) => {
      const r = svgs[i];
      out += src.slice(last, b.index);
      last = b.index + b[0].length;
      if (r.error) {
        console.warn(`⚠ Mermaid diagram #${i + 1} not rendered: ${r.error.split('\n')[0]}`);
        out += b[0];
      } else {
        // Single line: a blank line would end the HTML block in Markdown.
        out += `<figure class="md-mermaid">${r.svg.replace(/\s*\n\s*/g, ' ')}</figure>`;
      }
    });
    return out + src.slice(last);
  } finally {
    await page.close();
  }
}
