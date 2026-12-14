---
title: Look
summary: the shape of headings, cards, tables and covers
group: Customize
output: block
aliases: [style, theme, brand, css, customize, options]
look: [corners, headingWeight, headingSpacing, headingCase, eyebrow, highlight, notes, kpis, steps, cards, tables, cover, markers, numbers, images]
---

Colors and fonts belong to the brand; `look` sets the shape of the layout. Write it in `brand.json` for every document, or in one document as below. A single block can differ: `::: cards {look=filled}`. For anything else, a brand can add its own CSS, and `{.my-class}` marks a block for it.

````markdown
---
look:
  corners: square
  headingCase: uppercase
  highlight: text
  kpis: rule
  cards: filled
  tables: grid
---

## A different ==look==

::: kpis
- **340** visitors a day
- **42** seats
:::

::: cards
- **Garden room** A covered terrace.
- **Sound study** For the main room.
:::

| Step | Duration |
|---|---|
| Design | 8 weeks |
| Build | 5 months |
````
