---
title: Diagrams
summary: flowcharts, schedules and other Mermaid diagrams
group: Text
output: block
aliases: [mermaid, diagram, flowchart]
---

Drawn in the colors of the brand. In documents, prefer `flowchart TD` (top to bottom); on slides, `LR` with six boxes at most.

`````markdown
```mermaid
flowchart LR
  A[Listen] --> B[Design]
  B --> C{Approval}
  C -->|Yes| D[Build]
  C -->|Changes| B
```
`````
