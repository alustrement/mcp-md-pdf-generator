---
title: Images
summary: pictures, photo and logo of the brand
group: Text
output: block
aliases: [image, photo, logo, portrait]
---

Paths are relative to the Markdown file. `{.portrait}` gives a photo its place on slides and print pieces, `{.logo}` sizes a logo. `![]({{logo}})` and `![]({{portrait}})` use the images of the brand. On slides, `![bg right:40%](photo.jpg)` fills one side.

````markdown
![](photo.jpg)

::: center
*A caption is simply a centered paragraph.*
:::
````
