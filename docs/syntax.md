# Markdown syntax

Reference shared by documents (`mcp-md-pdf-generator doc`), slide decks (`mcp-md-pdf-generator slides`) and print pieces (`mcp-md-pdf-generator print`). One topic at a time, with an image of the result: `mcp-md-pdf-generator guide <topic>`. Everything on paper: `mcp-md-pdf-generator cheatsheet`.

## Editorial conventions

- **Eyebrow** (`######`): a few words above a heading that give its context. Optional.

  ```markdown
  ###### Our method
  ## Four steps, one team
  ```

- **Highlight** `==text==`: a single key passage per heading or slide, never more.
- Audience and tone: the brand's `editorial.md`, if there is one.
- Automatic typography: `'` becomes `’` and `"…"` becomes `“…”` in English, `« … »` in French.

## Names and contact details

Variables are replaced everywhere in the Markdown (except in code). Their values come from `identity` in the brand's `brand.json`, completed or replaced by `identity` in the frontmatter:

```yaml
identity:
  person: Jane Doe
  role: Architect
  email: jane@example.com
  phone: "+44 20 7946 0000"   # in quotes, otherwise YAML reads a number
```

- When the frontmatter names **another person** than the brand, the brand's personal details are not used: `person`, `role`, `email`, `phone`, `linkedin` and the photo.
- When it names **another company**, nothing from the brand's identity is used, logo included.

Any other `identity` field can be used too. A variable without a value is dropped, along with its line when it stands alone (bullet, image), and the build reports it. `{{person|Jane Doe}}` gives a value to use instead.

| Variable | Content |
|---|---|
| `{{person}}` | person's name |
| `{{role}}` | job title |
| `{{company}}` | company |
| `{{email}}` | email address |
| `{{phone}}` | phone number |
| `{{website}}` | website |
| `{{linkedin}}` | LinkedIn profile |
| `{{tagline}}` | business in one sentence |
| `{{location}}` | location |
| `{{portrait}}` | path to the photo: `![]({{portrait}})` |
| `{{logo}}` | path to the logo: `![]({{logo}}){.logo}` |

## Blocks (shared by every output)

A block opens with `::: name` and closes with `:::`. To nest blocks, the parent takes **more colons** than its children (`:::::` > `::::` > `:::`).

| Block | Output | Expected content |
|---|---|---|
| `::: note Title` | remark | free text (title optional) |
| `::: warn Title` | point of attention | free text |
| `::: key Title` | dark panel: key message | free text |
| `::: quote Author` | pull quote, author below | one paragraph |
| `::: hero` | title, introduction and image side by side (opening of a page) | `######` eyebrow, a heading, a paragraph, an image `![](…)` |
| `::: kpis` | key figures as cards | list `- **42%** label` |
| `::: steps` | numbered steps | list `1. **Title** description` |
| `::: cards` | cards (offers, options) | list `- **Title** description` |
| `::: checks` | checklist (deliverables, benefits) | plain list |
| `::::: cols` + `:::: col` | equal columns (2 to 4) | one `:::: col` per column |
| `::: qr https://…` | QR code of the text after `qr` | its caption (optional) |
| `::: center` | centered content | free |
| `::: small` | smaller text | free |

In `kpis`, `steps` and `cards`, each item **starts** with the `**bold**` text used as its figure or title. Aim for 3 to 4 items, 5 at most.

**Item foot**: in an item of `kpis`, `steps` or `cards`, or in a `col`, a `***` rule, indented like the text of the item, separates the body from the foot. The foot stays at the bottom after a thin line, and the feet of a row start at the same height. `foot="You get"` labels every foot; a `######` at the start of a foot replaces the label. An item can hold paragraphs, lists and blocks (the parent then takes more colons). Never `---` there: it separates slides.

```markdown
:::: steps {cols=3 foot="You get"}
1. **Listen** Interviews with staff and visitors.

   ***
   A summary of the needs.
2. **Design** Two layouts, tested on site.

   ***
   ::: checks
   - Plans
   - Budget
   :::
::::
```

Options go in braces at the end of the opening line, after the title if there is one: `::: cards {cols=2 look=filled}`.

| Option | Blocks | Effect |
|---|---|---|
| `cols=2` | `kpis`, `steps`, `cards` | items per row, 1 to 6 (default: automatic) |
| `widths=1:2` | `cols` | proportions of the columns (default: equal) |
| `image=left` | `hero` | image on the left (default: right) |
| `width=35%` | `hero` | share of the image (default: 28 %) |
| `size=30mm` | `qr` | width of the code (default: 24 mm, 200 px on slides) |
| `color=accent` | `qr` | color of the modules: `ink` (default), `body`, `accent`, `accentDark`, `band` |
| `logo=:name:` or `logo={{logo}}` | `qr` | pictogram or image in the middle of the code |
| `foot="You get"` | `kpis`, `steps`, `cards`, `cols` | label above the foot of each item (after `***`) |
| `look=rule`, `outline`, `filled` or `plain` | `note`, `warn`, `kpis`, `steps`, `cards` | frame of this block only |
| `.my-class` | all | CSS class, for the stylesheet of the brand |

```markdown
::::: cols
:::: col
### For the town
::: checks
- Works schedule
:::
::::
:::: col
### For the staff
::: checks
- Maintenance guide
:::
::::
:::::
```

## Pictograms

`:name:` draws a symbol of [Material Symbols](https://fonts.google.com/icons) the size of the text, in the accent color: any name from that library, written as on the site in lowercase with underscores (`:rocket_launch:`, `:groups:`, `:shield:`). `:name-fill:` gives the filled version (`:star-fill:`). The style (outlined, rounded or sharp) comes from the brand: `look.icons`.

Just before the **bold** title of a `kpis`, `steps` or `cards` item, the symbol becomes a round badge above the title; it also fits in a block title (`::: note :info: Good to know`). A name that does not exist stays as written (in slides, emoji codes such as `:smile:` still give an emoji).

```markdown
::: cards
- :groups: **Training** Your team at ease with the new tools.
- :shield: **Security** Your data stays with you.
:::
```

## Other elements

- **Tables**: align amounts to the right (`---:`).
- **Quotes** `>`: colored rule.
- **Diagrams**: ` ```mermaid ` blocks, rendered to SVG in the brand colors. Prefer `flowchart TD` (vertical) in documents; in slides, `LR` with 6 nodes at most.
- **Attributes** `{.class}` at the end of a line (markdown-it-attrs), for example `![](photo.jpg){.portrait}`.
- **Image shapes**: `{.shape-square}`, `{.shape-soft}`, `{.shape-round}`, `{.shape-circle}` or `{.shape-leaf}` after an image changes its shape; `look.images` sets the shape of every photo of the brand.
- **Footnotes** `[^1]`: grouped at the end of the document.
- **Images**: paths relative to the `.md` file.

## Look

Colors and fonts belong to the brand. `look` sets the shape of the layout: in `brand.json` for every document, in the frontmatter for a single one. Options left out keep the value of the brand, then of the neutral theme.

```yaml
look:
  corners: square
  cards: filled
  headingWeight: 600
```

| Option | Changes | Values |
|---|---|---|
| `corners` | corners of boxes, cards and images | `square` (right angles), `soft` (slightly rounded), `round` (clearly rounded) |
| `headingWeight` | weight of headings and key figures | 400 to 900 |
| `headingSpacing` | letter spacing of headings | `tight` (tight), `normal` (as designed by the font), `wide` (wide) |
| `headingCase` | case of headings | `none` (as written), `uppercase` (capitals) |
| `eyebrow` | small text above headings (######) and labels | `uppercase` (spaced capitals), `plain` (as written) |
| `highlight` | ==highlighted== text in headings; in running text, a thin underline | `underline` (thick underline), `marker` (marker pen), `text` (colored text, everywhere) |
| `notes` | note and warn blocks | `rule` (colored rule on one side), `outline` (thin border), `filled` (tinted background), `plain` (no frame) |
| `kpis` | kpis blocks | `rule` (colored rule on one side), `outline` (thin border), `filled` (tinted background), `plain` (no frame) |
| `steps` | steps blocks | `rule` (colored rule on one side), `outline` (thin border), `filled` (tinted background), `plain` (no frame) |
| `cards` | cards blocks | `rule` (colored rule on one side), `outline` (thin border), `filled` (tinted background), `plain` (no frame) |
| `tables` | tables | `band` (dark header, alternating rows), `lines` (horizontal lines only), `grid` (every cell framed) |
| `cover` | cover page and title slide | `band` (light, with a dark band at the bottom), `plain` (light, with a thin line), `dark` (dark all over) |
| `markers` | small decorative dots | `round` (round), `square` (square), `none` (none (bullets stay)) |
| `numbers` | chapter and step numbers | `padded` (01, 02), `plain` (1, 2) |
| `icons` | style of the pictograms (Material Symbols) | `outlined` (outlined), `rounded` (rounded), `sharp` (sharp) |
| `images` | shape of photos and portraits (not logos, pictograms or QR codes); left out, each layout keeps its own | `square` (right angles), `soft` (slightly rounded), `round` (clearly rounded), `circle` (disc, cropped square), `leaf` (rounded, one corner much more (bottom left)) |

## Documents (`mcp-md-pdf-generator doc`)

### Frontmatter

```yaml
---
brand: my-brand                         # declared name or path relative to the .md (default: this machine's)
title: Refurbishing the ==Riverside Library==   # otherwise, the first "#" of the file
subtitle: One sentence that sums up the promise of the document.
eyebrow: Proposal                       # document type, above the title on the cover page
format: a4                              # a4 | a5 | letter | a format of the brand | { size: [width, height] } in mm
orientation: portrait                   # portrait | landscape
client: Town of Example
clientLogo: client-logo.png             # optional, path relative to the .md
date: 2026-01-15                        # default: today; free text accepted
reference: P-2026-01
version: "1.0"
author: First LAST                      # default: the brand's person
meta: { Duration: 8 months }            # extra lines on the cover page
confidential: true                      # "Confidential" mention (cover + footer)
contact: true                           # contact card with photo at the end of the document
cover: true                             # false: simple header instead of the cover page
toc: true                               # default: automatic from 3 chapters
tocDepth: 2                             # heading levels listed in the contents
numbered: true                          # heading numbers
chapterBreak: false                     # true: each chapter starts on a new page
header: Short title                     # left header (default: the title)
headerRight: Town of Example            # right header (default: client, then the company)
lang: en                                # en | fr (labels, quotes, date; default: the brand's)
---
```

### Structure

- The highest heading level in use becomes the **chapter** (1, 2…). The next level becomes the section (1.1, 1.2…).
- Manual page break: a `<!-- pagebreak -->` line (or `\newpage`).
- The table of contents shows the actual page numbers (two print passes).

### Common document types

| Type (`eyebrow`) | Recommended options |
|---|---|
| Business proposal | `client`, `reference`, `confidential`, `contact`, chapters Context / Proposal / Budget |
| Meeting notes | `cover: false`, `date`, sections Decisions / Actions (who / what / when table) |
| Report, assessment | `toc: true`, `chapterBreak: true`, `kpis` as a summary |
| Memo, fact sheet | `cover: false`, `numbered: false` |

## Slides (`mcp-md-pdf-generator slides`)

[Marp](https://marpit.marp.app/) syntax: `---` separates slides. The default directives (brand theme, pagination, signed footer) are added automatically.

### Frontmatter

```yaml
---
brand: my-brand                     # same as for documents
title: Kick-off meeting             # HTML title and PDF metadata
lang: en
footer: Kick-off · Town of Example  # replaces the default signature
paginate: true
---
```

### Layouts (`<!-- _class: … -->` at the top of a slide)

| Class | Use |
|---|---|
| *(none)* | content slide: eyebrow, heading, content, signed footer, pagination |
| `cover` | title slide: eyebrow (context, client), `#` title with a `==highlight==`, one sentence. Add `![]({{portrait}}){.portrait}` for the photo |
| `chapter` | section divider (dark background): `###### Part 1`, `# Title`, one sentence |
| `dark` | content on a dark background (options, strong message) |
| `tint` | content on a tinted background (budget, table) |
| `statement` | one large central message |
| `end` | conclusion and contact: a closing title, `{{email}}` / `{{website}}` list, portrait |
| `middle` | centers vertically (can be combined: `<!-- _class: tint middle -->`) |
| `dense` | smaller text for a busy slide |

### Rules

- One idea per slide, 5 bullets at most, about 12 words per bullet.
- Content that overflows the slide is cut off: check every build visually.
- Speaker notes: an HTML comment `<!-- … -->` at the end of a slide (`--notes` to include them in the PDF).
- Marp background images: `![bg right:40%](image.jpg)`, `![bg](image.jpg)`.

### Formats

- `pdf` (default, with bookmarks), `html` (default, keyboard navigation, presenter mode with `p`, full screen with `f`)

## Print pieces (`mcp-md-pdf-generator print`)

Business cards, flyers and any other piece made of full pages: no header, footer, contents or cover page. Each build writes two PDFs:

- `name.pdf`: trimmed size, for screens and email;
- `name-printer.pdf`: with bleed, for the print shop. The trim and bleed boxes are set in the file.

### Frontmatter

```yaml
---
title: Business card
format: business-card       # required, see below
orientation: landscape      # optional: swaps width and height if needed
bleed: 3                    # mm of background beyond the trim edge (printer file)
cropMarks: false            # true: crop marks (printer file); many online print shops refuse them
colorMode: rgb              # rgb | cmyk (printer file only)
iccProfile: fogra39         # cmyk: fogra39 | fogra47 | gracol | path of an .icc file
outputs: [final, printer]   # default: both
safe: 3                     # mm inside the trim edge that text stays out of
margin: 5.5                 # mm from the trim edge to the content (default: from the size)
text: 7                     # body text in points (default: from the size)
---
```

| `format` | Trimmed size |
|---|---|
| `business-card` | 85 × 55 mm |
| `flyer-a5` | 148 × 210 mm |
| `flyer-a4` | 210 × 297 mm |
| `a4`, `a5`, `letter` | same sizes as documents |
| a format of the brand | declared in `formats` in its `brand.json` |
| `{ size: [100, 210], safe: 4 }` | any size, in mm |

### Faces

One `face` block = one page. After the name come a label (`front`, `back`…) and a background: `light` (default), `tint` or `dark`. Everything must be inside a face; a file without any `face` block is a single light face.

```markdown
::::: face front light
![]({{portrait}}){.portrait}

# {{person}}

{{company}}

:::: bottom
- {{email}}
- {{website}}
::::
:::::

::::: face back dark
###### For growing companies

# Documents that ==look like you==
:::::
```

| Block | Output |
|---|---|
| `:::: bottom` | content pushed to the bottom of the face |
| `:::: band` | dark strip across the face; placed last, it runs down to the edge |

All the other blocks work too. Text, blocks and titles are scaled to the format. `![]({{portrait}}){.portrait}` goes to the top right corner.

### Rules

- One idea per face, very little text.
- Text of at least 6 pt on a business card.
- Content that does not fit is cut off: the build reports it, face by face.

### RGB or CMYK?

Presses print in CMYK; screens display RGB. The final file always stays in RGB. For the printer file, the print shop's instructions decide:

| Situation | `colorMode` |
|---|---|
| The print shop asks for CMYK, or prints in offset | `cmyk`, with the profile it names |
| The print shop asks for RGB, or converts files itself | `rgb` |
| Office or home printer | `rgb` |

| `iccProfile` | Paper and region |
|---|---|
| `fogra39` (default) | coated paper (glossy, silk), Europe |
| `fogra47` | uncoated paper, Europe |
| `gracol` | coated paper, North America |
| path of an `.icc` file | profile supplied by the print shop |

- Bright colors, greens, blues and oranges above all, look duller in CMYK: the inks cannot reach them. Very pale tints can turn grayish. Most PDF viewers only approximate CMYK on screen: ask for a printed proof when the exact shade matters.
- Dark text in a brand color is printed with several inks. Keep very small text large and bold enough to stay sharp.
- The settings of the usual print shop (`colorMode`, `iccProfile`, `bleed`, `cropMarks`) can be saved once in the brand, under `print` in its `brand.json`.
