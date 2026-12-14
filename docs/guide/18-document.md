---
title: Documents
summary: cover page, contents, page size
group: Files
output: doc
aliases: [doc, frontmatter, cover, toc, contents]
look: [cover, numbers]
---

The lines between `---` describe the document. The contents appear from three chapters, with real page numbers. `cover: false` replaces the cover page with a simple header, `format: a5` changes the size, `<!-- pagebreak -->` starts a new page. All the settings: full reference.

````markdown
---
title: Refurbishing the ==Riverside Library==
subtitle: New uses for a building that everyone knows.
eyebrow: Proposal
client: Town of Example
date: 2026-01-15
toc: true
---

# The library today

The main room is full from 4 pm.

# Our proposal

## A project in four steps

Listen, design, build, adjust.
````
