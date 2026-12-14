---
name: md-help
description: Interactive cheat sheet of the Markdown syntax used by md-doc, md-slides and md-print (blocks, pictograms, columns, tables, diagrams, cover pages, slide layouts, contact details, look), with the code to copy and an image of the result. Use it when the user asks how to write, lay out or restyle something in these documents, what is possible, or when the user types /md-help.
argument-hint: [topic or question]
allowed-tools: Read, Write, Bash(mcp-md-pdf-generator *)
---

# /md-help: interactive cheat sheet

Answer in the user's language, one topic at a time.

1. **Find the topic** of `$ARGUMENTS`. `mcp-md-pdf-generator guide` lists them. Without a question, present the list in a few lines grouped by purpose, and ask what the user wants to make.
2. **Show it**:

   ```bash
   mcp-md-pdf-generator guide <topic> [--brand brand] -o /path/to/scratchpad/example.png
   ```

   `<topic>` can also be a block name (`cards`) or a word (`contact`, `cover`). Read the image, then give the code to copy, what it produces and the options that matter for the question. Give the path of the image.
3. **Continue as a conversation**: suggest two or three related topics. To show a variation, write it to a file in the scratchpad and build it with `doc`, `slides` or `print`, then `preview`.
4. **Appearance**: `guide look` lists what can be changed, for one document (`look` in the frontmatter) or for every document of a brand (`look` in its `brand.json`). Edit a brand only if the user asks for it.

Everything at once: `mcp-md-pdf-generator guide all` (text), `mcp-md-pdf-generator cheatsheet -o cheatsheet.pdf` (PDF in the look of the brand). To produce a real file, continue with `/md-doc`, `/md-slides` or `/md-print`.
