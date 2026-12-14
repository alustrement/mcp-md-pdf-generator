---
name: md-slides
description: Generates a slide deck in the look of an installed brand (or the neutral theme) from a Markdown file or a brief, as 16:9 slides in navigable HTML and PDF, with a title slide, section dividers, key figures, steps and diagrams. Use it for a workshop, pitch, debrief, training or client meeting deck, or when the user types /md-slides.
argument-hint: <file.md | brief> [-o output] [-f pdf,html] [--brand brand]
allowed-tools: Read, Write, Edit, Bash(mcp-md-pdf-generator *)
---

# /md-slides: slide deck

Syntax, then the editorial guidelines of the brand: `mcp-md-pdf-generator guide all [--brand brand]` ("Blocks" and "Slides" sections; read it before writing). One topic with an image: `mcp-md-pdf-generator guide <topic> -o example.png`. Starting point: `mcp-md-pdf-generator new slides <file.md>`.

If the command is missing, tell the user to install it: `npm install -g .` in the folder of the tool.

Write the slides in the user's language, or the one they ask for. Set `lang` in the frontmatter (`en` or `fr`) when it differs from the brand's.

## Workflow

1. **Choose the brand**: `mcp-md-pdf-generator brands` lists the brands and their folder (`*` = default). Take, in order, the one the user names, the one in the frontmatter (`brand:`), the default one. Its editorial guidelines, at the end of `guide all`, set the audience and the tone. Leave `--brand` out when the frontmatter or the default already fits.
2. **Identify the source** in `$ARGUMENTS`:
   - a `.md` file already split into slides (`---`): read it;
   - a document, notes or a brief: turn it into a storyline;
   - nothing: ask for the file or the topic.
3. **Settle the names and contact details.** Take, in order: what the user gives; what the brand contains (`identity` in its `brand.json`); what you already know about the user from the conversation, their instructions or a file they pointed to (an email signature, an earlier document). Put what the brand does not have under `identity` in the frontmatter (`person`, `role`, `company`, `email`, `phone`, `website`…; phone numbers in quotes) and use the variables (`{{email}}`…) in the text.
   - Only use details that clearly belong to the person or company the piece is for.
   - Never guess one, such as an email address built from a name. If the piece needs it (business card, contact card), ask; otherwise leave it out.
   - In the report, list the details used and where they come from, so that the user can correct them.
4. **Build the storyline** before writing the slides: main message, 3 to 5 parts, 8 to 15 slides for 30 minutes. Usual outline:
   1. `cover`;
   2. situation (`kpis` if there are figures);
   3. one `chapter` per part;
   4. content (`steps`, `cards`, `cols` + `checks`, table on `tint`; a Material Symbols pictogram `:name:` before the card titles helps tell them apart);
   5. `statement` for the main message;
   6. `end` with the contact details.

   Starting from existing documents does not mean copying everything: one idea per slide.
5. **Write the Markdown** following the guide:
   - a heading (`##`) that states the idea of the slide, with an eyebrow (`######`) for the context if useful;
   - one `==highlight==` per slide at most;
   - 5 bullets at most;
   - speaker notes in a `<!-- … -->` comment when the talk goes beyond the slide.

   Do not rewrite the user's source file without their agreement: create a new file (`name.slides.md`) in the current folder, or where the user says.
6. **Generate**:

   ```bash
   mcp-md-pdf-generator slides <file.md> [--brand brand] [-o output] [-f pdf,html] [--notes]
   ```

   Default: `.pdf` and `.html` next to the `.md`.
7. **Check visually**: content that overflows a slide is cut off without warning.

   ```bash
   mcp-md-pdf-generator preview <output.pdf> --dpi 40 --cols 3 -o /path/to/scratchpad/sheet.png
   ```

   Read the contact sheet. Look for:
   - text cut off or touching the footer: split the slide, or add the `dense` class;
   - a slide that is too empty: `middle` or `statement`;
   - cramped cards (4 at most);
   - a diagram that is too small (fewer nodes, or `TD`).

   Fix, then regenerate.
8. **Report**: paths of the files, number of slides, storyline in one line per part, items the user still has to fill in. Open the `.html` in a browser to present (`f` for full screen, `p` for presenter mode).

## Content guidelines

- Never invent prices, client references or figures: use the ones provided, otherwise write "[to be completed]".
- Identity and brand-specific styles: in the brand folder (`brand.json`, `slides.css`). Shape of the layout: `look`, in the frontmatter for one document, in `brand.json` for the brand (`guide look`). Change a brand only if the user asks for it.
