---
title: Images
summary: pictures, photo and logo of the brand
group: Text
output: block
aliases: [image, photo, logo, portrait, shape, shapes, leaf, circle]
look: [images, corners]
---

Paths are relative to the Markdown file. `{.portrait}` gives a photo its place on slides and print pieces, `{.logo}` sizes a logo. `{.shape-square}`, `{.shape-soft}`, `{.shape-round}`, `{.shape-circle}` or `{.shape-leaf}` sets the shape of one image; `look.images` sets it for every photo, portraits included. `![]({{logo}})` and `![]({{portrait}})` use the images of the brand. On slides, `![bg right:40%](photo.jpg)` fills one side.

````markdown
![](photo.jpg){.shape-leaf}

::: center
*A caption is simply a centered paragraph.*
:::
````
