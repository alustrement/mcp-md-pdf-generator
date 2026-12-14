// Tools and prompts of the MCP server, shared by stdio (server.mjs) and HTTP (http.mjs).
//   get_guide        syntax and the brand's editorial guidelines, to read before writing
//   show_syntax      interactive cheat sheet: a topic, its example and the result
//   generate_doc     Markdown → PDF document (+ HTML), returns a preview of the pages
//   generate_slides  Markdown → PDF / HTML, returns a preview of the slides
//   generate_print   Markdown → business card, flyer… (final + printer PDFs)
//   preview_pdf      pages of a PDF as an image, to check a detail
// Prompts: md-doc, md-slides, md-print (full workflow), md-help (help with the syntax).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { ROOT, listBrands, loadBrand } from '../lib/brand.mjs';
import { formatNames } from '../lib/formats.mjs';
import { OUTPUTS, findTopic, topicList, topicText } from '../lib/guide.mjs';
import { DEFAULT_DIR } from './files.mjs';
import { runJob } from './jobs.mjs';

const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const STEPS = {
  doc: `1. Call get_guide (with the brand, if one is specified) and follow its conventions and editorial guidelines. Use blocks sparingly.
2. Settle the names and contact details (see below), then write the full Markdown with a frontmatter: title, eyebrow (document type), client, subtitle; confidential and contact for a client document; lang if it differs from the brand's. A Material Symbols pictogram (:name:, see Pictograms in the guide) before the titles of a block's items helps tell them apart: on every item or none.
3. Call generate_doc with markdown (or source if a file already exists), and output if a location was requested.
4. Examine the returned preview: headings stranded at the bottom of a page, nearly empty pages, unreadable tables or diagrams. Fix and regenerate.
5. Give the path of the PDF and list what the user still has to fill in.`,
  slides: `1. Call get_guide (with the brand, if one is specified): Blocks and Slides sections, editorial guidelines.
2. Build the storyline: cover, situation, one chapter per part, content (kpis, steps, cards, cols + checks, table on tint; a Material Symbols pictogram :name: before the card titles helps tell them apart), statement for the main message, end with the contact details. One idea per slide, 5 bullets at most.
3. Write the Markdown (slides separated by ---, <!-- _class: … --> at the top of a slide, ![]({{portrait}}){.portrait} on cover and end if the brand has a photo).
4. Call generate_slides with markdown (or source).
5. Examine the preview: text cut off or touching the footer (split the slide, or use the dense class), empty slide (middle or statement). Fix and regenerate.
6. Give the paths (open the .html to present: f for full screen, p for presenter mode).`,
  print: `1. Call get_guide (with the brand, if one is specified): Blocks and Print sections, editorial guidelines.
2. Choose the format and the content of each face: one idea per face, very little text, contact details from the brand variables. Be proactive about color: unless the request or the brand settles it, ask who prints the piece and on which paper, and recommend RGB or CMYK (see "RGB or CMYK?" in the guide). If the user cannot answer, generate in RGB and offer the CMYK version.
3. Write the Markdown: format in the frontmatter, identity if the brand does not have the right contact details (see below), one ::: face block per side (front light, back dark), ::: bottom for the contact details, ::: band for a strip across the face.
4. Call generate_print with markdown (or source).
5. Examine the preview: content cut off, text too small or too dense, empty areas. Fix and regenerate.
6. Give both paths: the final PDF for screens and email, the "-printer" PDF for the print shop, with its color mode and profile.`,
};

const PROMPTS = {
  doc: ['Document (PDF)', "Write and generate a PDF document in a brand's look (proposal, meeting notes, report…).", 'a document'],
  slides: ['Slide deck', "Write and generate a slide deck in a brand's look (workshop, pitch, debrief…).", 'a slide deck'],
  print: ['Print piece', "Write and generate a print piece in a brand's look (business card, flyer…).", 'a print piece'],
};

const IDENTITY = `Names and contact details: use what the user gives, then what the brand contains, then what you already know about the user from this conversation and their files (an email signature, an earlier document). Put what the brand does not have in \`identity\` in the frontmatter, never in the body. Only use details that clearly belong to the person or company the document is for. Never guess one, such as an email address built from a name: ask for what is missing if the piece needs it (a business card, a contact card), otherwise leave it out. Tell the user which details you used and where they come from.`;

const INSTRUCTIONS = `Turns Markdown into branded PDFs: documents, slide decks, business cards and flyers.
- To produce a file: get_guide first, then generate_doc, generate_slides or generate_print.
- When the user asks how to write something, what is possible, or how to change the appearance: show_syntax. It returns the explanation, the code and an image of the result; show the code in your answer. Let them explore: suggest two or three related topics, and render their own variations by passing \`markdown\`.
- ${IDENTITY}`;

const HOSTED_GUIDE = `# Hosted server

This server has no access to the user's files. Pass the whole document in \`markdown\`. The only images available are those of the brand ({{logo}}, {{portrait}}) and data: URIs: file paths and web addresses are not loaded, \`clientLogo\` is ignored, \`brand\` and \`iccProfile\` only accept names. Results are download links that expire.`;

const image = (png) => ({ type: 'image', data: png, mimeType: 'image/png' });
const duration = (minutes) => (minutes < 120 ? `${Math.round(minutes)} minutes` : `${Math.round(minutes / 60)} hours`);

/** Errors are answers the model can act on, not protocol failures. */
const safely = (handler) => async (args) => {
  try {
    return { content: await handler(args) };
  } catch (e) {
    return { isError: true, content: [{ type: 'text', text: String(e?.message ?? e) }] };
  }
};

/** MCP server working on `files` (see files.mjs). */
export function createServer(files) {
  const { hosted } = files;
  const server = new McpServer({ name: 'mcp-md-pdf-generator', version }, { instructions: INSTRUCTIONS });
  const brands = listBrands();

  const brand = z
    .string()
    .optional()
    .describe(
      `Brand to apply: ${brands.map((b) => b.name).join(', ')} ("default" = neutral theme)${hosted ? '' : ', or the absolute path of a brand folder'}. ` +
        `Default: "brand:" in the frontmatter, then ${brands.find((b) => b.isDefault)?.name ?? 'the default brand'}.`
    );
  const source = hosted
    ? { markdown: z.string().min(1).describe('Full Markdown content, frontmatter included.'), brand }
    : {
        source: z.string().optional().describe('Path to an existing .md file (~ accepted).'),
        markdown: z.string().optional().describe('Full Markdown content, frontmatter included. Written to disk next to the PDF.'),
        brand,
        output: z
          .string()
          .optional()
          .describe(`Path of the output PDF (~ accepted). Default: next to the source, or ${DEFAULT_DIR} when markdown is provided.`),
      };
  const returns = hosted ? 'Returns download links, to give to the user,' : 'Returns the output paths';

  /** Builds check it too; this is for what is read in this process. */
  const brandRef = (ref) => {
    if (hosted && ref && !brands.some((b) => b.name === ref)) {
      throw new Error(`Unknown brand: ${ref} (available: ${brands.map((b) => b.name).join(', ')})`);
    }
    return files.brandRef(ref);
  };

  async function build(kind, args, options, preview) {
    const { md, out } = files.prepare(args, kind);
    const job = { kind, input: md, options: { out, brand: files.brandRef(args.brand), ...options }, preview };
    const { written, warnings, sheet } = await runJob(job, { isolated: hosted });
    const { exports } = files;
    const lines = [
      hosted ? null : `Source: ${md}`,
      ...written.map((f) => `Generated: ${files.locate(f)}`),
      hosted ? `These links work for ${files.ttlMinutes} minutes, without signing in.` : null,
      ...(exports ? written.map((f) => `Copied: ${exports.copy(f)}`) : []),
      exports
        ? `The copies stay ${duration(exports.ttlMinutes)} in ${exports.as}/, where the user's other tools can reach them: to keep one, move it out of there (for example with a notes or files tool).`
        : null,
      sheet ? `Pages: ${sheet.pages}` : null,
      ...warnings.map((w) => `Warning: ${w}`),
      sheet
        ? `Preview below${sheet.shown < sheet.pages ? ` (first ${sheet.shown} pages)` : ''}: check for stranded headings, overflows, nearly empty pages. Details: preview_pdf.`
        : null,
    ].filter(Boolean);
    return [{ type: 'text', text: lines.join('\n') }, ...(sheet ? [image(sheet.png)] : [])];
  }

  server.registerTool(
    'get_guide',
    {
      title: 'Syntax guide and brand guidelines',
      description:
        "Markdown syntax and template conventions (::: note/key/hero/kpis/steps/cards/checks/cols/qr blocks, item feet under ***, :name: pictograms, document frontmatter, slide classes), followed by the brand's editorial guidelines. Read it before writing a document or a slide deck.",
      inputSchema: { brand },
      annotations: { readOnlyHint: true },
    },
    safely(async (args) => {
      const { editorial } = loadBrand({ ref: brandRef(args.brand) });
      const guide = readFileSync(join(ROOT, 'docs/syntax.md'), 'utf8');
      return [{ type: 'text', text: [hosted && HOSTED_GUIDE, guide, IDENTITY, editorial].filter(Boolean).join('\n\n') }];
    })
  );

  server.registerTool(
    'show_syntax',
    {
      title: 'Interactive cheat sheet',
      description:
        'Helps the user with the syntax. Without arguments: the list of topics. With `topic` (a topic, a block name such as "cards", or a word such as "contact", "icons" or "look"): explanation, example to copy, options, and an image of the result in the brand’s look. With `markdown`: an image of that Markdown, to show a variation or try something, without creating a file. Use it whenever the user asks how to write, lay out or restyle something.',
      inputSchema: {
        topic: z.string().optional().describe('Topic to explain. Leave out for the list.'),
        markdown: z.string().optional().describe('Markdown to render instead of the example of the topic.'),
        as: z.enum(OUTPUTS).optional().describe('What `markdown` is: content only (block, default), or a whole doc, slides or print piece.'),
        brand,
      },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ topic: name, markdown, as, brand: ref }) => {
      const resolved = brandRef(ref);
      if (!name && !markdown) return [{ type: 'text', text: `${topicList()}\n\nCall show_syntax with a topic to get its example and see the result.` }];
      const topic = name && findTopic(name);
      const options = { as: markdown ? (as ?? topic?.output) : topic.output, brand: resolved };
      const { sheet, warnings } = await runJob({ kind: 'example', input: markdown ?? topic.example, options }, { isolated: hosted });
      const text = [!markdown && topicText(topic, resolved), ...warnings.map((w) => `Warning: ${w}`)].filter(Boolean).join('\n\n');
      return [...(text ? [{ type: 'text', text }] : []), image(sheet.png)];
    })
  );

  server.registerTool(
    'generate_doc',
    {
      title: 'Generate a document (PDF)',
      description: `Generates a paginated document in the chosen brand’s look (cover page, paginated table of contents, headers) from Markdown. A4 by default; \`format\` in the frontmatter changes the page size. ${returns} and a preview of the pages to check.`,
      inputSchema: { ...source, html: z.boolean().optional().describe('Also write a self-contained HTML version.') },
    },
    safely((args) => build('doc', args, { html: args.html }, { dpi: 50, cols: 4 }))
  );

  server.registerTool(
    'generate_slides',
    {
      title: 'Generate a slide deck',
      description: `Generates a 16:9 slide deck in the chosen brand’s look (Marp theme) from Markdown: PDF and navigable HTML by default. ${returns} and a preview of the slides to check (overflowing content is cut off).`,
      inputSchema: {
        ...source,
        formats: z.array(z.enum(['pdf', 'html'])).optional().describe('Default: ["pdf", "html"].'),
        notes: z.boolean().optional().describe('Include speaker notes in the PDF.'),
      },
    },
    safely((args) => {
      const formats = args.formats?.length ? [...new Set(['pdf', ...args.formats])] : ['pdf', 'html'];
      return build('slides', args, { formats, notes: args.notes }, { dpi: 30, cols: 4 });
    })
  );

  server.registerTool(
    'generate_print',
    {
      title: 'Generate a print piece (business card, flyer…)',
      description:
        'Generates a print piece in the chosen brand’s look from Markdown: one ::: face block per side, size set by `format` in the frontmatter (' +
        `${formatNames().join(', ')}, a format of the brand, or a custom size in mm). ` +
        `By default, writes a PDF at the trimmed size and a "-printer" PDF with bleed (crop marks optional). The printer file is RGB unless \`colorMode: cmyk\` is set in the frontmatter or the brand: when the piece goes to a print shop and nothing settles it, ask the user which one the print shop expects, with a recommendation. ${returns} and a preview of each face to check.`,
      inputSchema: source,
    },
    safely((args) => build('print', args, {}, { width: 900, cols: 2 }))
  );

  server.registerTool(
    'preview_pdf',
    {
      title: 'Preview PDF pages',
      description: 'Renders one or more pages of a PDF as an image, to examine a layout detail.',
      inputSchema: {
        pdf: z.string().describe(hosted ? 'Download link of a PDF generated by this server.' : 'Path to the PDF (~ accepted).'),
        first: z.number().int().min(1).describe('First page.'),
        last: z.number().int().min(1).optional().describe('Last page (default: the first one).'),
      },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ pdf, first, last = first }) => {
      const job = { kind: 'preview', input: files.find(pdf), preview: { dpi: 90, cols: 2, first, last: Math.max(first, last) } };
      const { sheet } = await runJob(job, { isolated: hosted });
      return [image(sheet.png)];
    })
  );

  for (const [kind, [title, description, what]] of Object.entries(PROMPTS)) {
    server.registerPrompt(
      `md-${kind}`,
      {
        title,
        description,
        argsSchema: { topic: z.string().describe(hosted ? 'Brief, topic or existing Markdown.' : 'Brief, topic or path to an existing .md file.') },
      },
      ({ topic }) => ({
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Produce ${what} from: ${topic}

Workflow:
${STEPS[kind]}

${IDENTITY}

Write the content in the language of the request. Never invent prices, client references or figures: use the ones provided, otherwise write "[to be completed]". ${
                hosted
                  ? 'This server is remote: it only takes `markdown` (no `source`, no `output`) and returns download links that expire, to give to the user instead of paths.'
                  : 'Do not overwrite an existing file of the user: write a new version next to it.'
              }`,
            },
          },
        ],
      })
    );
  }
  server.registerPrompt(
    'md-help',
    {
      title: 'Help with the syntax',
      description: 'Interactive cheat sheet: learn what can be written, see the result, try variations.',
      argsSchema: { topic: z.string().optional().describe('What you want to write or change. Leave empty to see what exists.') },
    },
    ({ topic }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Help me with the Markdown syntax of this tool${topic ? `: ${topic}` : ''}.

${topic ? 'Find the topic that answers with show_syntax, and show me the code to copy and the result.' : 'Call show_syntax to get the topics, present them in a few lines grouped by purpose, and ask me what I want to make.'}
Then continue as a conversation: one topic at a time, two or three suggestions of what to look at next, and, when I ask for a change, render the new version with show_syntax and its \`markdown\` argument. Answer in my language. Do not generate a file until I ask for one.`,
          },
        },
      ],
    })
  );
  return server;
}
