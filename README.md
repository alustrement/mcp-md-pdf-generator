# mcp-md-pdf-generator

Turn Markdown into branded PDFs, from the command line, through an MCP server or with Claude Code skills.

The engine knows nothing about any brand: colors, fonts, look, logo and tone of voice come from an external folder, chosen on each build. A neutral theme is included. Names and contact details come from the brand or from the document itself.

- `mcp-md-pdf-generator doc`: document in A4, A5, Letter or any other size (cover page, paginated table of contents, headers and footers, layout blocks);
- `mcp-md-pdf-generator slides`: 16:9 slide deck, as a PDF and as navigable HTML for presenting (Marp);
- `mcp-md-pdf-generator print`: business card, flyer or any other print piece, with bleed, crop marks and CMYK colors for the print shop.

They all share the same syntax. To learn it:

```bash
mcp-md-pdf-generator guide                        # what can be written
mcp-md-pdf-generator guide cards -o example.png   # one topic: explanation, code, image of the result
mcp-md-pdf-generator cheatsheet                   # everything as a PDF, in the look of your brand
```

Claude does the same in a conversation, with `/md-help` in Claude Code or the `show_syntax` tool of the MCP server: ask "how do I put two columns?" or "show me the cards with a border". Full reference: [docs/syntax.md](docs/syntax.md).

## Requirements

Node 22.12 or later. Everything else comes with `npm install`, including Ghostscript (as WebAssembly) for CMYK output and the page previews.

Chrome does the rendering. The one installed on your machine is used if there is one (set `CHROME_PATH` to choose it). Otherwise, a copy is downloaded once into `~/.cache/mcp-md-pdf-generator` (about 400 MB). On Ubuntu 23.10 and later, the system refuses the sandbox of a downloaded Chrome: install Chrome from its official package, or use the [Docker image](#http-server), which contains everything.

Fonts are embedded from the brand.

## Usage

```bash
npm install -g .                                  # from a clone of this repository
mcp-md-pdf-generator doc proposal.md              # → proposal.pdf
mcp-md-pdf-generator doc proposal.md --html       # + self-contained proposal.html
mcp-md-pdf-generator slides workshop.md           # → workshop.pdf + workshop.html
mcp-md-pdf-generator slides workshop.md -f pdf    # → workshop.pdf only
mcp-md-pdf-generator doc proposal.md -b default   # → with another brand
mcp-md-pdf-generator print card.md                # → card.pdf + card-printer.pdf (with bleed)
mcp-md-pdf-generator preview proposal.pdf         # → proposal.png, all pages at a glance
mcp-md-pdf-generator new doc proposal.md          # starts from a template: doc, slides, business-card, flyer
```

For development: `npm test`, `npm run examples` (rebuilds `out/example-*`), `npm run test:image -- <image>` (tries a Docker image).

From Claude Code: `/md-doc`, `/md-slides` and `/md-print`, followed by a `.md` file or a brief, and `/md-help` for the syntax. The skills live in `skills/` and are symlinked into `~/.claude/skills/`. They apply the requested brand, or the default one. A brand can ship its own shortcuts in its repository (for example `/my-brand-doc`).

## Brands

A brand is a folder, usually its own repository. It contains no executable code:

| File | Role |
|---|---|
| `brand.json` | required: identity, colors, fonts, image paths |
| `doc.css`, `slides.css`, `print.css` | optional: loaded after the `themes/*.css` base; relative `url(…)` files are embedded |
| `editorial.md` | optional: audience and tone, passed on to Claude. Only use brands you trust |

```json
{
  "schema": 1,
  "name": "my-brand",
  "lang": "en",
  "identity": { "person": "…", "role": "…", "company": "…", "tagline": { "en": "…", "fr": "…" }, "email": "…", "phone": "…", "website": "…", "linkedin": "…", "location": "…" },
  "images": { "logo": "logo.svg", "portrait": "portrait.jpg" },
  "colors": { "accent": "#2f5d8c", "highlight": "#e0a03a", "band": "#1f2a3a" },
  "fonts": { "body": { "family": "Inter", "fallback": "Arial, sans-serif", "files": { "fonts/inter-400.woff2": "400", "fonts/inter-400i.woff2": "400 italic" } } },
  "look": { "corners": "round", "cards": "outline", "tables": "lines", "cover": "dark" },
  "mermaid": { "pie5": "#f6d28a" },
  "formats": { "square-card": { "size": [65, 65], "safe": 3 } },
  "print": { "colorMode": "cmyk", "iccProfile": "fogra39", "bleed": 3, "cropMarks": false }
}
```

Only `schema` is required.

- **`lang`**: default language of the output (`en` or `fr`), for labels, quotes and dates. A document can override it in its frontmatter.
- **`colors` and `fonts`** (`display`, `body`, `mono`): missing entries fall back to the neutral theme, [brands/default/brand.json](brands/default/brand.json), which has the full list.
- **`identity` and `images`**: never inherited. A missing item is simply not displayed. A brand shared by several people can keep to the company: each document then gives the person in its frontmatter ([names and contact details](docs/syntax.md#names-and-contact-details)).
- **`look`**: shape of the layout, see below.
- **`mermaid`**: adjusts the [Mermaid theme variables](https://mermaid.js.org/config/theming.html) derived from the colors.
- **`formats`**: page formats of the brand, in millimetres, used like the built-in ones (`format: square-card`). A brand can also redefine a built-in format, for example `business-card` in the US size. Keys: `size` (required), `safe`, `margin`, `text` (body size in points), `orientation`.
- **`print`**: default settings of print pieces, typically what your usual print shop asks for. See [RGB or CMYK?](docs/syntax.md#rgb-or-cmyk)

### Changing the layout

From the simplest to the most flexible:

1. **`look`** in `brand.json`: corners, weight and case of headings, highlight, frame of notes, figures, steps and cards, tables, cover page, numbers, style of the pictograms. [All the options](docs/syntax.md#look). One document can differ with `look` in its frontmatter.
2. **Options of a block**: `::: cards {cols=2 look=filled}`, `::::: cols {widths=1:2}`.
3. **CSS of the brand**: `doc.css`, `slides.css` and `print.css` are loaded last and can change everything. Every block has a class (`.md-cards`, `.md-note`…), `{.my-class}` adds yours, and `.cover-decor` (cover page) and `.md-decor` (print pieces) are empty elements meant for decoration. Use the variables of the brand (`var(--accent)`, `var(--r)` for the corners…) rather than fixed values.

### Choosing the brand

The brand is chosen in this order:

1. `--brand` (or `-b`): declared name, or path to a folder;
2. `brand:` in the frontmatter (path relative to the `.md`);
3. `default` in `config.local.json`;
4. the neutral theme (`default`).

`mcp-md-pdf-generator brands` lists the available brands. Names are declared in `config.local.json`, at the root and not versioned (paths relative to this repository):

```json
{ "default": "my-brand", "brands": { "my-brand": "../my-brand-theme" } }
```

Environment variables do the same without a file: `MD_PDF_BRANDS_DIR`, a folder that contains one folder per brand, and `MD_PDF_BRAND`, the default brand.

## MCP server

Tools: `get_guide`, `show_syntax` (interactive cheat sheet), `generate_doc`, `generate_slides`, `generate_print`, `preview_pdf`. Prompts: `md-doc`, `md-slides`, `md-print`, `md-help`.

### Local server (stdio)

It reads and writes your files. When no location is requested, they go to `~/Documents/mcp-md-pdf-generator`.

```json
{ "mcpServers": { "mcp-md-pdf-generator": { "command": "mcp-md-pdf-generator", "args": ["mcp"] } } }
```

### HTTP server

For remote clients, over Streamable HTTP. The image `ghcr.io/alustrement/mcp-md-pdf-generator` (Intel and ARM) contains Chromium, Ghostscript and the fonts, with the neutral theme only. With [compose.yaml](compose.yaml):

```bash
export MD_PDF_TOKEN=$(openssl rand -hex 32)
docker compose up              # http://localhost:3000/mcp
```

Tags: `1.2.3`, `1.2`, `1` and `latest`. The latest version is rebuilt every week with the security updates of Chromium: pull it regularly.

Without Docker, on Linux or macOS: `mcp-md-pdf-generator serve`.

**Add your brands** by mounting them in `/brands`. The folder name is the name of the brand, and `MD_PDF_BRAND` sets the default one. Changes to a brand apply to the next build, without a restart; a new mount needs a new container.

```yaml
environment:
  MD_PDF_BRAND: my-brand
volumes:
  - ../my-brand-theme:/brands/my-brand:ro
```

Where mounting a folder is not possible, build your own image. Keep it private if the brand contains personal details:

```dockerfile
FROM ghcr.io/alustrement/mcp-md-pdf-generator:1
COPY . /brands/my-brand
ENV MD_PDF_BRAND=my-brand
```

Connect Claude Code:

```bash
claude mcp add --transport http md-pdf http://localhost:3000/mcp --header "Authorization: Bearer $MD_PDF_TOKEN"
```

Clients send the Markdown and receive download links, which expire.

| Variable | Role | Default |
|---|---|---|
| `MD_PDF_TOKEN` | token that clients must send; required as soon as the server is reachable from outside the machine | none |
| `MD_PDF_PUBLIC_URL` | address of the server as seen by its users, for the download links | address of the request |
| `MD_PDF_HOST`, `MD_PDF_PORT` | listening address | `127.0.0.1`, `3000` (`0.0.0.0` in Docker) |
| `MD_PDF_BRANDS_DIR`, `MD_PDF_BRAND` | folder of the brands, and default one | none (`/brands` in Docker), neutral theme |
| `MD_PDF_FILE_TTL` | how long generated files are kept, in minutes | `60` |
| `MD_PDF_MAX_JOBS` | simultaneous builds | `2` |
| `MD_PDF_EXPORT_DIR` | existing folder where each generated PDF or HTML is also copied, as `<name>-<id>.pdf` (never the Markdown) | none |
| `MD_PDF_EXPORT_AS` | name of that folder in the answers of the tools, as the user's other tools see it | `exports` |
| `MD_PDF_EXPORT_TTL` | how long the copies are kept, in minutes | `1440` |
| `MD_PDF_AUTH=none` | no token, when a proxy in front of the server already checks access | |

**Keeping the files.** Download links expire, and a client often cannot pass a file from one tool to another. `MD_PDF_EXPORT_DIR` gives the results to the user's other tools: mount a folder that a notes or files MCP server also sees, and the model moves the copy it wants to keep where it belongs. Only the copies made by the server are removed from that folder.

What to know before opening it to others:

- **Use HTTPS**, through a reverse proxy: the token travels with each request.
- **Documents are isolated**: they can read neither the files of the server nor the network. The only images available are those of the brand and `data:` URIs.
- **Every client can use every brand** of the server, contact details included.
- **Download links need no token**: anyone who has the link can open the file until it expires.
- **One shared token, no OAuth**: clients that only support OAuth need a gateway in front of the server.
- **In Docker, Chromium runs without its own sandbox**: the container replaces it. Keep the restrictions of [compose.yaml](compose.yaml).

## Project layout

| Path | Role |
|---|---|
| `brands/default/` | neutral theme, in the same format as external brands |
| `themes/doc.css` | document layout, shared by every brand |
| `themes/slides.css` | slide layout, shared by every brand |
| `themes/print.css` | layout of print pieces, on top of `doc.css` |
| `lib/brand.mjs` | brand loading, CSS and Markdown variables |
| `lib/doc.mjs` | Markdown → HTML → PDF (headless Chrome, two-pass table of contents) |
| `lib/print.mjs` | Markdown → print pieces (bleed, crop marks, exact page boxes) |
| `lib/cmyk.mjs`, `profiles/` | RGB → CMYK conversion (Ghostscript) and its color profiles |
| `lib/formats.mjs` | built-in, brand and custom page formats |
| `lib/slides.mjs`, `lib/marp-engine.mjs` | Marp CLI call with the theme and the extensions |
| `lib/markdown.mjs` | `::: note`, `::: kpis`… blocks, shared by every output |
| `lib/icons.mjs` | `:name:` pictograms ([Material Symbols](https://fonts.google.com/icons)) |
| `lib/mermaid.mjs` | diagrams pre-rendered to SVG in the brand colors |
| `templates/` | complete examples, also used by `mcp-md-pdf-generator new` |
| `lib/look.mjs` | options of the look and their CSS |
| `lib/guide.mjs`, `docs/guide/` | interactive cheat sheet: one file per topic |
| `lib/preview.mjs` | PDF pages → PNG contact sheet |
| `lib/browser.mjs` | finds, downloads and starts Chrome |
| `mcp/tools.mjs` | MCP tools and prompts, shared by both servers |
| `mcp/server.mjs`, `mcp/http.mjs` | stdio and HTTP servers |
| `mcp/jobs.mjs`, `mcp/worker.mjs` | one process per build, with a queue and a time limit |
| `mcp/files.mjs` | local paths, or temporary files behind download links |
| `Dockerfile`, `compose.yaml` | HTTP server with everything it needs |
| `.github/workflows/` | tests, and publication of the image when a `v1.2.3` tag is pushed |
| `skills/` | Claude Code skills `/md-doc`, `/md-slides`, `/md-print` and `/md-help` |
| `test/` | tests (`npm test`) |

## Extending the templates

- Colors, contact details, brand-specific decoration: in the brand folder.
- Shared layout: `themes/*.css`, with no hard-coded colors. The variables (`--accent`, `--highlight`, `--band`…) come from `brand.json`.
- New block: add it to `BLOCKS` (`lib/markdown.mjs`), style it in both base stylesheets (`.md-<name>` class), and add a topic in `docs/guide/`.
- New look option: add it to `LOOK` (`lib/look.mjs`) and to `docs/syntax.md`.

## License

[AGPL-3.0-or-later](LICENSE): if you distribute a modified version or offer it as an online service, you must share its source code. Your brands and the files you generate are yours.

Pictograms are [Material Symbols](https://fonts.google.com/icons) by Google, under the Apache-2.0 license.

CMYK conversion uses [Ghostscript](https://www.ghostscript.com), through [@okathira/ghostpdl-wasm](https://github.com/okathira/ghostpdl-wasm), under the AGPL-3.0 license. Its terms apply when you redistribute this tool or offer it as an online service. The color profiles are described in [profiles/README.md](profiles/README.md).
