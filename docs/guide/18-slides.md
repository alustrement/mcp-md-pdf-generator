---
title: Slide decks
summary: slides and their layouts
group: Files
output: slides
aliases: [slide, deck, presentation, layouts]
look: [cover, markers]
---

`---` separates slides. A comment at the top chooses the layout: `cover`, `chapter`, `tint`, `dark`, `statement`, `end`, to which `middle` (centered) and `dense` (smaller text) can be added. A comment at the end is a speaker note.

````markdown
---
title: Kick-off meeting
---

<!-- _class: cover -->

###### Kick-off meeting
# The ==Riverside Library==

---

<!-- _class: chapter -->

###### Part 1
# Our proposal

---

###### Method
## Three steps

::: steps
1. **Listen** Interviews.
2. **Design** Two layouts.
3. **Build** Works by zone.
:::

---

<!-- _class: tint -->

## A tinted slide

- For a table or a budget

---

<!-- _class: dark -->

## A dark slide

::: cards
- **Garden room** A covered terrace.
- **Sound study** For the main room.
:::

---

<!-- _class: statement -->

## One ==message==, nothing else.

---

<!-- _class: end -->

# Thank you

- hello@example.com

<!-- A note for the speaker. -->
````
