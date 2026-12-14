---
name: md-print
description: Generates a print piece (business card, flyer, or any custom size) in the look of an installed brand (or the neutral theme) from a Markdown file or a brief, as a PDF at the trimmed size and a print-shop PDF with bleed and optional crop marks. Use it for a business card, flyer, leaflet or other printed piece, or when the user types /md-print.
argument-hint: <file.md | brief> [-o output.pdf] [--brand brand]
allowed-tools: Read, Write, Edit, Bash(mcp-md-pdf-generator *)
---

# /md-print: print piece

Syntax, then the editorial guidelines of the brand: `mcp-md-pdf-generator guide all [--brand brand]` ("Blocks" and "Print pieces" sections; read it before writing). One topic with an image: `mcp-md-pdf-generator guide <topic> -o example.png`. Starting points: `mcp-md-pdf-generator new business-card <file.md>` and `new flyer <file.md>`.

If the command is missing, tell the user to install it: `npm install -g .` in the folder of the tool.

Write the piece in the user's language, or the one they ask for. Set `lang` in the frontmatter (`en` or `fr`) when it differs from the brand's.

## Workflow

1. **Choose the brand**: `mcp-md-pdf-generator brands` lists the brands and their folder (`*` = default). Take, in order, the one the user names, the one in the frontmatter (`brand:`), the default one. Its editorial guidelines, at the end of `guide all`, set the audience and the tone. Leave `--brand` out when the frontmatter or the default already fits.
2. **Identify the source** in `$ARGUMENTS`: an existing `.md` file (read it), a brief (write the piece), or nothing (ask for it).
3. **Settle the names and contact details.** Take, in order: what the user gives; what the brand contains (`identity` in its `brand.json`); what you already know about the user from the conversation, their instructions or a file they pointed to (an email signature, an earlier document). Put what the brand does not have under `identity` in the frontmatter (`person`, `role`, `company`, `email`, `phone`, `website`…; phone numbers in quotes) and use the variables (`{{email}}`…) in the text.
   - Only use details that clearly belong to the person or company the piece is for.
   - Never guess one, such as an email address built from a name. If the piece needs it (business card, contact card), ask; otherwise leave it out.
   - In the report, list the details used and where they come from, so that the user can correct them.
4. **Settle the print settings**: format, bleed, crop marks, color mode. Start from what the request, the frontmatter and `print` in the brand's `brand.json` already say. Without any indication, keep 3 mm of bleed and no crop marks.

   **Be proactive about color: RGB or CMYK?** Most users do not know the question exists, and a wrong choice costs a print run. When nothing settles it, raise it yourself, once, with a recommendation:
   - ask who prints the piece, on which paper, and whether the print shop gives file instructions;
   - a print shop that asks for CMYK, or prints in offset: recommend `colorMode: cmyk`, with `iccProfile: fogra39` (coated paper, Europe), `fogra47` (uncoated paper, Europe), `gracol` (coated paper, North America) or the `.icc` file it supplies;
   - a print shop that asks for RGB or converts files itself, or an office printer: recommend `rgb`;
   - explain the consequence in one sentence: bright colors look duller in CMYK, and the PDF for screens stays in RGB either way.

   If the user cannot answer now, do not block: generate in RGB, say so, and offer the CMYK version as the next step. If they always use the same print shop, offer to save its settings under `print` in the brand.
5. **Write the Markdown**: one `face` block per side, one idea per face, very little text. A flyer or a brochure opens well with a `hero` block (title, introduction, photo); `::: qr` puts an address within reach of a phone. Do not rewrite the user's source file without their agreement: create a new file (`name.print.md`) next to it.
6. **Generate**:

   ```bash
   mcp-md-pdf-generator print <file.md> [--brand brand] [-o output.pdf]
   ```

   Writes `name.pdf` (trimmed size) and `name-printer.pdf` (with bleed).
7. **Check visually**, at 300 dpi for a business card and 100 dpi for a flyer:

   ```bash
   mcp-md-pdf-generator preview <output.pdf> --dpi 300 --cols 2 -o /path/to/scratchpad/faces.png
   ```

   Look for content reported as too large, text that is too small or too dense, large empty areas. In the `-printer` file, backgrounds must run to the edge of the bleed. In CMYK, check its layout only: the preview renders CMYK shades approximately, so do not judge colors from it. Suggest a printed proof when the exact shade matters. Fix, then regenerate.
8. **Report**: both paths and what each is for, the trimmed size, the bleed, the color mode of the printer file (and its profile in CMYK), what the user still has to fill in.

## Content guidelines

- Never invent contact details, prices, client references or figures: use the ones provided, otherwise write "[to be completed]".
- Brand-specific styles and formats: in the brand folder (`print.css`, `formats` in `brand.json`). Shape of the layout: `look`, in the frontmatter for one document, in `brand.json` for the brand (`guide look`). Change a brand only if the user asks for it.
