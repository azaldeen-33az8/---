# docgen

Builds the downloads for every chapter JSON (SPEC.md "Generated downloads"):

- `content/<class>/files/NN-slug.pptx`: 16:9 bilingual deck. English is in the left column (LTR) and Arabic in the right column (`rtl="1"`, right-aligned). The deck has a title slide with the logo, content slides paginated from the blocks, and "Check yourself" slides with the questions but no answers.
- `content/<class>/files/NN-slug-en.pdf` and `NN-slug-ar.pdf`: A4 PDFs printed by Chromium with a white print theme. Each has a cover with the logo, page numbers in the footer, the quiz, and an answer key with explanations at the end.

```bash
npm run content:build                         # all content/**/NN-*.json (from repo root)
npm --workspace tools/docgen run build -- content/computer-fundamentals/01-introduction-to-computer.json
node tools/docgen/src/index.js <file.json>... # same as above
```

Requirements:
- Playwright and Chromium. The tool resolves `playwright` locally first, then from global installs (`NODE_PATH`, `/opt/node22/lib/node_modules`, ...). Never run `playwright install`.
- Fonts are bundled from npm (`@fontsource/noto-naskh-arabic`, `@fontsource/noto-sans`). They are loaded through `file://` `@font-face` rules, and the build fails if they do not load.
- Env `CONTENT_DIR` overrides `../../content`.

Notes:
- Inline SVG diagrams are rasterised to PNG for the slides on a transparent background, so they keep the dark-theme colours. In the PDFs they are inlined, with the palette remapped for white paper.
- Slides use a faint Islamic-geometric pattern background, generated as a JPEG: a triangular grid plus pinwheels, light gray at about 4–6% opacity.
- PPTX text uses Arial for both languages, so it is portable. Slide pagination estimates text length per column; blocks that are too long are split by list item, table row, code line or sentence.
