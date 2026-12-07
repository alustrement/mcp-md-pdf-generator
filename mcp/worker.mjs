// One build or preview, in its own process: a stuck or failing job never affects
// the server, and jobs running side by side do not share warnings or settings.
import { buildDoc } from '../lib/doc.mjs';
import { renderExample } from '../lib/guide.mjs';
import { contactSheet } from '../lib/preview.mjs';
import { buildPrint } from '../lib/print.mjs';
import { buildSlides } from '../lib/slides.mjs';

const BUILD = { doc: buildDoc, slides: buildSlides, print: buildPrint };

const warnings = [];
console.log = console.info = (...a) => console.error(...a);
console.warn = (...a) => {
  const msg = a.join(' ');
  // Marp's own log lines are noise for the caller.
  if (!/^\[\s*(INFO|WARN)\s*\]|Insecure local file|^\s{4,}/.test(msg)) warnings.push(msg);
  console.error(msg);
};

async function run({ kind, input, options, preview }) {
  if (kind === 'example') {
    const { png, ...counts } = await renderExample(input, options);
    return { written: [], warnings, sheet: { ...counts, png: png.toString('base64') } };
  }
  const written = kind === 'preview' ? [input] : await BUILD[kind](input, options);
  const pdf = written.find((f) => f.endsWith('.pdf'));
  let sheet;
  try {
    const { png, ...counts } = await contactSheet(pdf, preview);
    sheet = { ...counts, png: png.toString('base64') };
  } catch (e) {
    if (kind === 'preview') throw e;
    warnings.push(`Preview unavailable: ${e.message}`); // the files themselves are fine
  }
  return { written, warnings, sheet };
}

process.once('message', async (job) => {
  let reply;
  try {
    reply = { result: await run(job) };
  } catch (e) {
    reply = { error: String(e?.message ?? e) };
  }
  process.send(reply, () => process.exit(0));
});
