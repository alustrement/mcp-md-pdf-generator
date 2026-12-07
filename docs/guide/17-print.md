---
title: Cards and flyers
summary: business cards, flyers, bleed and colors
group: Files
output: print
aliases: [face, bottom, band, business-card, flyer, cmyk, bleed]
---

One `face` block per side, on a `light`, `tint` or `dark` background. `bottom` pushes its content down, `band` draws a dark strip. Sizes: `business-card`, `flyer-a5`, `flyer-a4`, or `{ size: [100, 210] }` in mm. A second file with bleed is written for the print shop; `cropMarks: true` and `colorMode: cmyk` change it.

````markdown
---
format: business-card
outputs: [final]
---

::::: face front light
# {{person|Jane Doe}}

{{company|Example Studio}}

:::: bottom
- {{email|jane@example.com}}
- {{phone|+44 20 7946 0000}}
::::
:::::

::::: face back dark
# Places people ==want to stay in==

:::: bottom
example.com
::::
:::::
````
