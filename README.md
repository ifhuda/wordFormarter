# Smart Word Formatter — Document Styling Studio

Upload a Word document, let the app detect its structure (title, headings 1–6, body text, lists, tables, captions), pick a formatting template, review and correct the detected headings, preview the result, and download a clean `.docx` that uses **real Word styles**. No words get retyped.

> **Advanced formatting, simple configuration.** One click for the default path, and progressive disclosure for everything else.

![workflow](docs/workflow.svg)

## Features

| Area | What you get |
|---|---|
| Upload & validation | Drag & drop, `.docx` only (extension + MIME + ZIP signature), size limit, rejects `.doc`, `.docm`/VBA, and password-protected files. The original file is never modified. |
| Heading detection | Combines three kinds of evidence: **Word styles / outline levels**, **typed numbering** (`BAB I`, `1.`, `1.1`, `1.1.1`, `A.`, `I.`, `a)`), and **visual cues** (size relative to body text, bold, caps, isolation). Levels for unstyled documents come from the order in which numbering schemes appear, not from font size alone. Every decision shows its confidence and reasons. |
| Manual review | Automatic or manual mode, per-paragraph role changes, "apply to all similar paragraphs", ignore a detection, revert to automatic. |
| Formatting | Page setup (A3/A4/A5/Letter/Legal/custom, orientation, margins, gutter, header/footer distance, cm/in), fonts, size, color, B/I/U/S, caps, character spacing, alignment, line spacing (multiple / exact / at least), spacing before/after, indents (first line / hanging), keep with next, keep lines together, page break before, outline level. |
| Headings 1–6 | Independent style per level, heading presets (Classic, Thesis, Modern, Proportional), "Apply to all headings" for font/color/alignment/spacing. |
| Header & footer | Keep the document's own, or generate: text, page numbers (5 formats, left/center/right, header or footer), different first page, different odd & even pages. |
| Lists | Preserved numbering; optional bullet glyph, first-level number format, indent per level, spacing, automatic multilevel heading numbering. |
| Tables | Font, size, header background/text color, borders (all/horizontal/outer/none), cell padding, alignment, width, repeat header row. |
| Presets | Professional Standard, Academic / Formal, Business Report, Compact Document, Custom. All are editable. |
| Templates | Create, edit (with live preview), duplicate, delete, set default, import/export JSON, restore presets to factory settings. |
| Quality tools | Inconsistent-formatting detector, heading hierarchy validation, smart auto-fix with confirmation, before/after comparison, change report. |
| Safety | Every export is checked: text, paragraph count/order, tables, rows, images, hyperlinks, footnotes, sections, page breaks, fields, bookmarks, embedded objects and list numbering must match the original, or the file is discarded. The package is re-opened before it is offered for download. |
| Batch | Up to 20 files, one template, ZIP download, open any file for manual review. |
| UX | 3-panel workspace (structure · preview · settings), 8-step guided workflow, undo/redo (Ctrl+Z / Ctrl+Y), dark mode, responsive layout. |
| API | `POST /api/format` and `POST /api/analyze` for automation (optional API key). |

## Architecture in one paragraph

Everything runs on a single **TypeScript OOXML engine** (`src/lib/engine`) that edits the document's WordprocessingML directly with JSZip + xmldom. It only rewrites the parts it owns (`document.xml`, `styles.xml`, `numbering.xml`, `settings.xml`, generated headers/footers, relationships and content types). Images, footnotes, comments, charts, SmartArt, embedded objects and custom XML are carried over byte-for-byte. The same engine runs **in the browser** (the UI never uploads documents) and **in Node** (API routes, tests). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for why this replaces the python-docx service suggested in the brief.

```
src/
  app/                    Next.js App Router pages + API routes
  components/             UI (ui/ = shadcn-style primitives, workspace/, settings/)
  lib/engine/
    ooxml/                package (zip, rels, content types), xml helpers, schema element order, body walker
    parser/               style resolver (docDefaults → style chain → direct), feature extraction, stats
    detection/            text patterns + structure detection (outline stack)
    analysis/             inconsistency detector, hierarchy validation, auto-fix plan
    formatter/            style manager, paragraph/run cleaning, tables, page setup, headers/footers, numbering
    template/             template types, presets, units, JSON schema validation
  lib/store/              zustand stores (workspace w/ undo history, templates, settings)
  lib/storage/            IndexedDB repositories (templates, recent documents)
tests/                    vitest: fixtures for every QA scenario × every preset
```

## Quick start

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # 50 engine tests
```

Requirements: Node.js ≥ 20.9. See [docs/INSTALLATION.md](docs/INSTALLATION.md), [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_MAX_UPLOAD_MB` | `25` | Max .docx size in the browser UI |
| `NEXT_PUBLIC_MAX_BATCH_FILES` | `20` | Max files per batch |
| `API_MAX_UPLOAD_MB` | `25` | Max upload for `/api/*` (Vercel caps request bodies at 4.5 MB) |
| `API_KEY` | – | If set, `/api/format` and `/api/analyze` require `x-api-key` |
| `BUILD_STANDALONE` | `0` | `1` emits the standalone server bundle (Docker) |

## API

```bash
# Format with a preset
curl -F file=@report.docx -F preset=academic-formal \
     http://localhost:3000/api/format -o report_formatted.docx

# Custom template + manual role overrides (paragraph index → role)
curl -F file=@report.docx -F template=@my.swf-template.json \
     -F 'overrides={"12":"heading2","40":"normal"}' \
     http://localhost:3000/api/format -o out.docx

# Structure, stats and issues as JSON
curl -F file=@report.docx http://localhost:3000/api/analyze
```

Presets: `professional-standard`, `academic-formal`, `business-report`, `compact-document`, `custom-blank`. The response header `X-SWF-Report` contains a URL-encoded JSON summary.

## Known limitations (tested, not guessed)

- **Not verified in Microsoft Word inside this build environment.** Output was validated by the integrity checker, re-parsed by python-docx, and rendered by LibreOffice for every fixture × preset (42 files). Open a few real documents in Word before rolling this out.
- Text inside **text boxes / shapes** is preserved but not restyled.
- **Charts, SmartArt, equations** are preserved, not reformatted.
- **Tracked changes** are kept; formatting is applied around them. Accept or reject revisions in Word before finalizing.
- The **browser preview** (docx-preview) approximates Word's layout, so page breaks can differ. The `.docx` is the source of truth.
- Fonts such as **Aptos** need to be installed on the reader's machine; otherwise Word substitutes them.
- "Numbering style" changes only the **first level** of numbered lists, on purpose, to avoid breaking multilevel lists.
- Automatic heading numbering on headings that already contain **typed numbers** ("1.1 …") shows both numbers. The app warns you about this.
- Live preview runs on the main thread: about 1 s per change for documents around 2,000 paragraphs. A Web Worker is the next step for very large files.

## License

MIT
