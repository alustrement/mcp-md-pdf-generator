---
title: Pictograms
summary: Material Symbols, alone or as a badge on cards
group: Blocks
output: block
aliases: [icons, icon, pictogram, picto, symbols, material]
look: [icons]
---

`:name:` draws any symbol of [Material Symbols](https://fonts.google.com/icons), named as on that site (lowercase, underscores: `:rocket_launch:`), the size of the text and in the accent color. `:name-fill:` gives the filled version. Placed just before the **bold** title of a `kpis`, `steps` or `cards` item, it becomes a round badge above the title. A name that does not exist stays as written.

````markdown
::: cards
- :groups: **Training** Your team at ease with the new tools.
- :autorenew: **Processes** Repetitive tasks rethought.
- :shield: **Security** Your data stays with you.
:::

::: note :info: Good to know
Call us :call: or write to us :mail:. We love it :favorite-fill:
:::
````
