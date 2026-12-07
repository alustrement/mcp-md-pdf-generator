// Marp engine: Marp Core + Markdown extensions (same blocks as documents) +
// typography (’ apostrophe, quotes depending on the language).
import { blocksMarkdown } from './markdown.mjs';

export default ({ marp }) => {
  const fr = process.env.MD_PDF_LANG === 'fr';
  marp.markdown.set({
    typographer: true,
    quotes: fr ? ['«\u00a0', '\u00a0»', '“', '”'] : '“”‘’',
  });
  marp.markdown.enable(['replacements', 'smartquotes'], true);
  return marp.use(blocksMarkdown, JSON.parse(process.env.MD_PDF_LOOK));
};
