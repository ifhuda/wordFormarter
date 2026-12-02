# Architecture & processing strategy

## 1. Why there is no Python service

The brief suggested python-docx. We evaluated it against the preservation requirements before choosing a strategy:

| Requirement | python-docx | Direct OOXML (this engine) |
|---|---|---|
| Edit paragraph/run formatting | ✅ | ✅ |
| Edit `styles.xml` incl. docDefaults, linked char styles, theme fonts | Partial (no docDefaults API, theme fonts need lxml) | ✅ |
| Numbering (`numbering.xml`) | ❌ no API, needs raw lxml | ✅ |
| Create header/footer parts with fields, odd/even, first page | Partial | ✅ |
| Per-section page setup (mixed orientation) | ✅ | ✅ |
| Paragraphs inside content controls (`w:sdt`, TOC) | ❌ skipped by `document.paragraphs` | ✅ walked explicitly |
| Preserve images, footnotes, comments, SmartArt, OLE objects | ✅ (opaque parts carried over) | ✅ (same principle) |
| Runs in the browser (privacy, no upload) | ❌ | ✅ |
| Deploys on Vercel without a second service / 4.5 MB body limit | ❌ | ✅ |

python-docx is itself a thin layer over the same XML. Every hard requirement (numbering, docDefaults, sdt, headers) would need raw lxml anyway. A TypeScript engine that edits the XML directly gives the same fidelity, runs in both the browser and Node, and removes a deployment unit.

**DOCX → HTML is never part of the processing path.** HTML (docx-preview) is only used for on-screen preview.

## 2. Pipeline

```
bytes ─► DocxPackage.load ─► parse (StyleResolver + features) ─► detectStructure ─► DocumentModel
                                                                           │
                                         user overrides (RoleAssignments) ─┤
                                                                           ▼
                         applyFormatting(copy of bytes, roles, template) ─► integrity check ─► re-open ─► .docx
```

### Package layer (`ooxml/`)
- Validates ZIP signature, `[Content_Types].xml`, main part type; rejects `.docm`, VBA projects, and OLE (encrypted/legacy).
- Parts are parsed lazily and only re-serialized when marked dirty. Everything else stays byte-identical in the ZIP.
- `order.ts` holds the ECMA-376 child sequences (`pPr`, `rPr`, `sectPr`, `tblPr`, `style`, `settings`, …). Every insertion goes through `insertOrdered`, because Word rejects out-of-order property elements.
- `walk.ts` defines the canonical body walk (paragraphs and tables, including those in `w:sdt`/`w:customXml`). Paragraph indices from this walk are the shared identifiers between parser, UI overrides and formatter.

### Parser (`parser/`)
- `StyleResolver` computes effective properties the way Word does: docDefaults → paragraph style chain (`basedOn`) → character style chain → direct formatting, with theme fonts resolved from `theme1.xml`.
- Features per paragraph: dominant font/size (weighted by characters), bold/italic/caps ratios, alignment, spacing, indentation, numbering (format via `numbering.xml`), style heading level, outline level, drawings, page/section breaks, typed pattern, TOC membership.

### Detection (`detection/`)
1. **Styles/outline**: `heading N`, Title, Subtitle, Caption, `outlineLvl` → fixed level, ~97% confidence.
2. **Typed patterns**: `BAB I`/`CHAPTER`, `1.`, `1.1`, `1.1.1`…, `A.`, `I.`, `a)`, `(1)` with a heading-likeness gate (short, no sentence ending, and emphasis for weak patterns).
3. **Visual**: size above body text, bold, caps, isolated line followed by body text.
4. **Outline stack**: the levels of unstyled headings come from the order in which schemes appear (`BAB` → `A.` → `1.` → `a.`). Dotted numbers attach to their parent depth. Styled headings reset the stack, so mixed documents stay coherent.
5. **List suppression**: consecutive weak items with the same scheme (e.g. `1. Satu`, `2. Dua`) are classified as lists, not headings.
6. **Title/subtitle by position**, only when no Title style exists.

### Formatter (`formatter/`)
- **Styles**: ensures built-in styles exist (matched by `w:name`, so localized Word documents work), then writes template values. Heading styles get explicit `ind`/`b=0`/etc. so they never inherit body first-line indents. Linked "Heading N Char" styles are synced. docDefaults get explicit fonts (theme fonts removed).
- **Paragraphs**: set `pStyle` by role, remove direct paragraph overrides the template controls (alignment, spacing, indent unless numbered), and keep explicit page breaks and section properties.
- **Runs**: remove direct font/size/spacing; keep emphasis (B/I/U) in body text by default, keep symbol fonts (Wingdings/Symbol) and East-Asian font choices, keep hyperlink styles.
- **Tables**: a dedicated "Table Text" paragraph style + `tblPr`/`tcPr` updates. Header row shading, borders, padding, width, repeat header.
- **Sections**: page size/orientation/margins on every `sectPr`; mixed orientation is preserved by default.
- **Headers/footers** (replace mode): new parts with fields (`PAGE`, `NUMPAGES`), tab-stop layout computed from the text width, odd/even and first-page variants, relationships and content types.
- **Numbering**: bullet glyphs, first-level number formats, indentation per level; optional multilevel heading numbering bound to Heading 1–6.

### Integrity gate
Before saving, the formatter compares before/after snapshots of `document.xml`: concatenated text, paragraph count, tables, rows, drawings, hyperlinks, foot/endnote refs, `sectPr`, page breaks, fields, bookmarks, embedded objects and list numbering. Any mismatch throws `IntegrityError` and nothing is offered for download. The saved package is then re-opened and parsed.

## 3. Storage

- Templates, preset edits and recent-document metadata live in **IndexedDB** behind `TemplateRepository` / `recentRepository`.
- Original documents are stored **only** if the user enables "Keep local copies" (consent, off by default).
- To move to a server database, implement the repository interfaces against an API backed by PostgreSQL. The UI is unaffected. SQLite was not used because Vercel's filesystem is ephemeral.

## 4. Testing

`tests/engine.test.ts` builds fixtures from raw WordprocessingML (`src/lib/sample/builder.ts`), covering every QA scenario from the brief:

- no heading styles, inconsistent headings
- multilevel numbering / Word lists
- tables, images, hyperlinks
- headers/footers, section breaks, portrait + landscape in one file, page breaks
- long documents (2,000 paragraphs: parse ≈0.3 s, apply ≈0.6 s in Node)

Each scenario is run against every preset with integrity assertions. Idempotency (format → format again gives byte-identical `document.xml`), override handling, header/footer generation, table formatting and template validation are tested separately.

`npm run test:export` writes every fixture × preset to `test-output/` for manual inspection in Word or LibreOffice.
