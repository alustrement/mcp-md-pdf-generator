---
title: Hero
summary: a title, an introduction and an image side by side, to open a page
group: Blocks
output: block
aliases: [accroche, intro, opening, header]
---

The heading becomes the title, between `#` and `##` in size, and the first paragraph after it a slightly larger introduction. The first paragraph made only of an image goes beside the text, on the right; `{image=left}` puts it on the left and `{width=35%}` sets its share (28 % by default). Without an image, the text takes the whole width. In a document, the title is neither numbered nor listed in the contents.

````markdown
::: hero
###### Town library
# A place people ==want to stay in==

Two years of works to open the library in the evening, with a garden room and a quieter reading room.

![](photo.jpg)
:::
````
