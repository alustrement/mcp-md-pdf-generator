---
title: Columns
summary: two to four blocks side by side
group: Blocks
output: block
aliases: [cols, col, layout]
---

The parent takes **more colons** than its children: `:::::` for `cols`, `::::` for each `col`, `:::` for what is inside. `{widths=1:2}` makes the second column twice as wide. A `***` rule in a column starts its foot, lined up with the others (see *foot*).

````markdown
::::: cols {widths=1:2}
:::: col
### For the town

::: checks
- Plans
- Schedule
:::
::::
:::: col
### For the staff

A moving plan for the collections, and a day of training on the new equipment.
::::
:::::
````
