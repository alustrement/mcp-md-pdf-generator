---
name: md-doc
description: Generates an A4 PDF document in the look of an installed brand (or the neutral theme) from a Markdown file or a brief, with a cover page, paginated table of contents, headers and layout blocks. Use it for a business proposal, meeting notes, a report, an assessment or a memo to produce as a PDF, or when the user types /md-doc.
argument-hint: <file.md | brief> [-o output.pdf] [--brand brand]
allowed-tools: Read, Write, Edit, Bash(mcp-md-pdf-generator *)
---

# /md-doc: PDF document

Syntax, then the editorial guidelines of the brand: `mcp-md-pdf-generator guide all [--brand brand]` (read it before writing or adapting a document). One topic with an image: `mcp-md-pdf-generator guide <topic> -o example.png`. Starting point: `mcp-md-pdf-generator new doc <file.md>`.

If the command is missing, tell the user to install it: `npm install -g .` in the folder of the tool.

Write the document in the user's language, or the one they ask for. Set `lang` in the frontmatter (`en` or `fr`) when it differs from the brand's.

## Workflow

1. **Choose the brand**: `mcp-md-pdf-generator brands` lists the brands and their folder (`*` = default). Take, in order, the one the user names, the one in the frontmatter (`brand:`), the default one. Its editorial guidelines, at the end of `guide all`, set the audience and the tone. Leave `--brand` out when the frontmatter or the default already fits.
2. **Identify the source** in `$ARGUMENTS`:
   - an existing `.md` file: read it;
   - a brief or a topic: write the document;
   - nothing: ask for the file or the topic.
3. **Settle the names and contact details.** Take, in order: what the user gives; what the brand contains (`identity` in its `brand.json`); what you already know about the user from the conversation, their instructions or a file they pointed to (an email signature, an earlier document). Put what the brand does not have under `identity` in the frontmatter (`person`, `role`, `company`, `email`, `phone`, `website`…; phone numbers in quotes) and use the variables (`{{email}}`…) in the text.
   - Only use details that clearly belong to the person or company the piece is for.
   - Never guess one, such as an email address built from a name. If the piece needs it (business card, contact card), ask; otherwise leave it out.
   - In the report, list the details used and where they come from, so that the user can correct them.
4. **Prepare the Markdown** following the guide:
   - frontmatter: `title`, `eyebrow` (document type), `client`, `subtitle` if relevant, `confidential` and `contact` for a client document;
   - structure: clear headings; `kpis`, `steps`, `cards`, `checks`, `key` blocks where they make the message easier to read, without overusing them; a Material Symbols pictogram (`:name:`, any name from fonts.google.com/icons) before the titles of a block's items when it helps tell them apart, on every item or none.

   Never rewrite the user's source file without their agreement. If a frontmatter has to be added or the content restructured, suggest the change or write a copy next to it (`name.doc.md`). A new document goes in the current folder, or where the user says.
5. **Generate**:

   ```bash
   mcp-md-pdf-generator doc <file.md> [--brand brand] [-o output.pdf] [--html]
   ```

   The PDF is written next to the `.md` (same name) unless `-o` is given. `--html` adds a self-contained HTML version.
6. **Check visually** before handing over:

   ```bash
   mcp-md-pdf-generator preview <output.pdf> -o /path/to/scratchpad/sheet.png
   ```

   Read the contact sheet, then zoom in on a page with `preview … --pages N --dpi 90` if needed. Look for:
   - headings stranded at the bottom of a page;
   - a nearly empty page: tighten the content, or add `<!-- pagebreak -->` in a more logical place;
   - a table that is too wide;
   - an unreadable diagram: switch to `flowchart TD` or use fewer nodes;
   - too many cards on one row (5 at most).

   Fix, then regenerate.
7. **Report**: path of the PDF, number of pages, notable layout choices, and an explicit list of what the user still has to fill in (amounts, names, dates).

## Content guidelines

- Prices: never invent any. Use the ones the user provides; otherwise leave an explicit field to complete ("[amount to be confirmed]").
- Identity and brand-specific styles: in the brand folder (`brand.json`, `doc.css`). Shape of the layout: `look`, in the frontmatter for one document, in `brand.json` for the brand (`guide look`). Change a brand only if the user asks for it.
