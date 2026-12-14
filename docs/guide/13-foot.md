---
title: Item foot
summary: what each card, step or column gives, lined up along the row
group: Blocks
output: block
aliases: [foot, footer, footers, '***']
---

In an item of `kpis`, `steps` or `cards`, or in a `col`, a `***` rule separates the body from the foot: indent it like the text of the item. The foot stays at the bottom, after a thin line, and the feet of a row start at the same height. `foot="You get"` gives every foot a label; a `######` at the start of a foot replaces it. The item can hold paragraphs, lists and blocks: the parent then takes more colons.

````markdown
:::: cards {cols=2 foot="You get"}
- **Garden room** A covered terrace for events, open from April to October.

  ***
  ::: checks
  - 60 seats
  - Heating and lighting
  :::
- **Evening access** Badge entry until 10 pm.

  ***
  ###### Included
  A badge for each member.
::::
````
