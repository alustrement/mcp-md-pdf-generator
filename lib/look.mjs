// Look: the shape of the layout, as opposed to its colors and fonts. Each option is
// chosen in `look` in brand.json, or in the frontmatter for a single document.
// Options become CSS variables used by themes/*.css, a class on blocks, or a few
// rules added after the base stylesheet.

const BLOCK = {
  rule: 'colored rule on one side',
  outline: 'thin border',
  filled: 'tinted background',
  plain: 'no frame',
};

/** Every option, its values and what they do. Also the source of the guide. */
export const LOOK = {
  corners: { about: 'corners of boxes, cards and images', values: { square: 'right angles', soft: 'slightly rounded', round: 'clearly rounded' } },
  headingWeight: { about: 'weight of headings and key figures', range: [400, 900] },
  headingSpacing: { about: 'letter spacing of headings', values: { tight: 'tight', normal: 'as designed by the font', wide: 'wide' } },
  headingCase: { about: 'case of headings', values: { none: 'as written', uppercase: 'capitals' } },
  eyebrow: { about: 'small text above headings (######) and labels', values: { uppercase: 'spaced capitals', plain: 'as written' } },
  highlight: { about: '==highlighted== text in headings (in running text: a thin underline, or colored text)', values: { underline: 'thick underline', marker: 'marker pen', text: 'colored text, everywhere' } },
  notes: { about: 'note and warn blocks', values: BLOCK },
  kpis: { about: 'kpis blocks', values: BLOCK },
  steps: { about: 'steps blocks', values: BLOCK },
  cards: { about: 'cards blocks', values: BLOCK },
  tables: { about: 'tables', values: { band: 'dark header, alternating rows', lines: 'horizontal lines only', grid: 'every cell framed' } },
  cover: { about: 'cover page and title slide', values: { band: 'light, with a dark band at the bottom', plain: 'light, with a thin line', dark: 'dark all over' } },
  markers: { about: 'small decorative dots', values: { round: 'round', square: 'square', none: 'none (bullets stay)' } },
  numbers: { about: 'chapter and step numbers', values: { padded: '01, 02', plain: '1, 2' } },
  icons: { about: 'style of the pictograms (Material Symbols)', values: { outlined: 'outlined', rounded: 'rounded', sharp: 'sharp' } },
  // Optional: left out, the stylesheets keep the shapes of their own layouts.
  images: {
    optional: true,
    about: 'shape of photos and portraits (not logos, pictograms or QR codes); left out, each layout keeps its own',
    values: { square: 'right angles', soft: 'slightly rounded', round: 'clearly rounded', circle: 'disc, cropped square', leaf: 'rounded, one corner much more (bottom left)' },
  },
};

/** Values of `LOOK` that a single block can also choose: `::: cards {look=outline}`. */
export const BLOCK_LOOKS = Object.keys(BLOCK);

/** Merges looks, the last one first in line, and rejects mistakes. */
export function resolveLook(...looks) {
  const look = {};
  for (const given of looks.filter(Boolean)) {
    if (typeof given !== 'object' || Array.isArray(given)) throw new Error('Invalid look: expected a list of options, such as { cards: outline }');
    for (const [key, value] of Object.entries(given)) {
      const option = Object.hasOwn(LOOK, key) && LOOK[key];
      if (!option) throw new Error(`Unknown look option: ${key} (available: ${Object.keys(LOOK).join(', ')})`);
      const ok = option.range ? typeof value === 'number' && value >= option.range[0] && value <= option.range[1] : Object.hasOwn(option.values, value);
      if (!ok) throw new Error(`Invalid look.${key}: ${value} (expected: ${option.range ? option.range.join(' to ') : Object.keys(option.values).join(', ')})`);
      look[key] = value;
    }
  }
  return look;
}

/** Elements with a dark background, in each stylesheet. */
const DARK = {
  doc: ':is(.md-key, .contact)',
  slides: 'section:is(.dark, .chapter, .end)',
  print: ':is(.md-face-dark, .md-band, .md-key)',
};
const HAIR = { doc: '0.75pt', slides: '1px', print: '0.75pt' };

/** Where ==highlight== keeps the look's stroke or marker pen; elsewhere it is a thin underline. */
const TITLES = ':is(h1, h2, h3, h4, h5, h6, .md-title)';

const HIGHLIGHT = {
  underline: () => '',
  // The marker pen is for headings only: running text keeps the thin underline.
  marker: (dark) => `
/* Drawn first, so that it does not cover the letters of the line above. */
${TITLES}:has(> mark) { isolation: isolate; }
${TITLES} mark { position: relative; z-index: -1; text-decoration: none; padding: 0 0.14em; background: color-mix(in srgb, var(--highlight) 38%, var(--card)); -webkit-box-decoration-break: clone; box-decoration-break: clone; }
${dark} ${TITLES} mark { background: color-mix(in srgb, var(--highlight) 38%, var(--band)); }`,
  text: (dark) => `
mark { text-decoration: none; color: var(--accent); }
${dark} mark { color: var(--highlight); }`,
};

const TABLES = {
  band: () => '',
  lines: (dark, hair) => `
th { background: none; color: var(--ink); border-bottom: calc(${hair} * 2) solid var(--ink); }
th:first-child, th:last-child { border-radius: 0; }
tbody tr:nth-child(even) td { background: none; }
${dark} th { background: none; color: var(--band-ink); border-bottom-color: var(--band-body); }
${dark} tbody tr:nth-child(even) td { background: none; }`,
  grid: (dark, hair) => `
table { border-collapse: collapse; }
th, td { border: ${hair} solid var(--line); }
th { background: var(--surface); color: var(--ink); }
th:first-child, th:last-child { border-radius: 0; }
tbody tr:nth-child(even) td { background: none; }
${dark} :is(th, td) { border-color: color-mix(in srgb, var(--band-body) 30%, var(--band)); }
${dark} th { background: color-mix(in srgb, var(--band-ink) 8%, var(--band)); color: var(--band-ink); }
${dark} tbody tr:nth-child(even) td { background: none; }`,
};

/** A dark cover is the light one with its colors swapped, brand decoration included. */
const SWAPPED = `
  --bg: var(--band);
  --ink: var(--band-ink);
  --body: var(--band-body);
  --muted: color-mix(in srgb, var(--band-body) 75%, var(--band));
  --line: color-mix(in srgb, var(--band-body) 28%, var(--band));
  --tint: color-mix(in srgb, var(--band-ink) 7%, var(--band));
  --card: var(--band);
  --accent: var(--highlight);`;
const COVER = {
  doc: {
    plain: `
.cover-band { left: 20mm; right: 20mm; padding: 0; background: none; color: var(--muted); border-top: 0.75pt solid var(--line); }
.cover-band b, .cover-band .dot { color: var(--ink); }`,
    dark: `
.cover {${SWAPPED}
  color: var(--body);
}
.cover-band { left: 20mm; right: 20mm; padding: 0; border-top: 0.75pt solid var(--line); }`,
  },
  slides: {
    plain: `
section.cover footer { left: 88px; right: 88px; padding: 0; background: none; color: var(--muted); border-top: 1px solid var(--line); }
section.cover footer::after { color: var(--ink); }`,
    dark: `
section.cover {${SWAPPED}
  background: var(--bg);
  color: var(--body);
}
section.cover footer { left: 88px; right: 88px; padding: 0; border-top: 1px solid var(--line); }`,
  },
};

/** Where the photos are, in each stylesheet, and the radius of a clearly rounded one. */
const PHOTOS = { doc: 'main', slides: 'section', print: '.md-content' };
const PHOTO_R = { doc: '4mm', slides: '24px', print: '4mm' };
/** Largest corner of a leaf. */
const LEAF_R = { doc: '16mm', slides: '110px', print: '16mm' };
const NOT_PHOTOS = ':not(.logo, .md-qr-logo, .emoji)';

/** Shape of an image: `look.images` for every photo, `{.shape-leaf}` for one of them. */
const SHAPE = (r, leaf) => ({
  square: 'border-radius: 0;',
  soft: `border-radius: calc(${r} * 0.45);`,
  round: `border-radius: ${r};`,
  circle: 'border-radius: 50%; aspect-ratio: 1; height: auto; object-fit: cover;',
  // Radii in proportion to the image, the same leaf on a large portrait and a small one;
  // capped, so that a wide photo gets round corners instead of stretched ones.
  leaf: `border-radius: min(9%, ${r}) min(9%, ${r}) min(9%, ${r}) min(36%, ${leaf});`,
});

function imageCss(look, kind) {
  const shapes = SHAPE(PHOTO_R[kind], LEAF_R[kind]);
  const img = `${PHOTOS[kind]} img`;
  return [
    look.images && `${img}${NOT_PHOTOS} { ${shapes[look.images]} }`,
    ...Object.entries(shapes).map(([name, css]) => `${img}.shape-${name} { ${css} }`),
  ]
    .filter(Boolean)
    .join('\n');
}

/** CSS of a look, to load after the base stylesheet. `kind`: doc, slides or print. */
export function lookCss(look, kind) {
  const vars = {
    r: { square: 0, soft: 0.45, round: 1 }[look.corners],
    'heading-strong': look.headingWeight,
    heading: Math.min(look.headingWeight, 700),
    tight: { tight: 1, normal: 0, wide: -1.5 }[look.headingSpacing],
    'heading-case': look.headingCase,
    'eyebrow-case': look.eyebrow === 'uppercase' ? 'uppercase' : 'none',
    'eyebrow-space': look.eyebrow === 'uppercase' ? 1 : 0,
    'dot-r': look.markers === 'square' ? '0' : '50%',
    dot: look.markers === 'none' ? 'none' : 'inline-block',
  };
  return [
    `:root {\n${Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`).join('\n')}\n}`,
    HIGHLIGHT[look.highlight](DARK[kind]),
    TABLES[look.tables](DARK[kind], HAIR[kind]),
    COVER[kind]?.[look.cover],
    imageCss(look, kind),
    look.numbers === 'plain' && '.md-steps > :where(ul, ol) > li::before, .md-steps > :where(ul, ol) > li > :where(.md-body)::before { content: counter(mdstep); }',
    // On the title slide, the dot also pushes the website to the right: only hide it.
    kind === 'slides' && look.markers === 'none' && 'section.cover footer::before { display: inline-block; background: none; }',
  ]
    .filter(Boolean)
    .join('\n');
}
