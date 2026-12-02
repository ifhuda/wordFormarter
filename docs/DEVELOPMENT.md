# Development guide

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server |
| `npm test` | Engine test-suite (vitest) |
| `npm run test:watch` | Tests in watch mode |
| `npm run test:export` | Writes every fixture × preset to `test-output/` to open in Word/LibreOffice |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Next + TypeScript rules) |
| `npm run check` | typecheck + lint + test |

## Code map & boundaries

The brief asks for separate UI, parser, detection, formatting and export layers. They are separated as follows:

| Layer | Location | Depends on |
|---|---|---|
| Package / XML | `src/lib/engine/ooxml` | jszip, xmldom |
| Document parser | `src/lib/engine/parser` | ooxml |
| Detection engine | `src/lib/engine/detection` | types only |
| Analysis (issues, auto-fix) | `src/lib/engine/analysis` | types only |
| Formatting + export engine | `src/lib/engine/formatter` | ooxml, parser, template |
| Templates | `src/lib/engine/template` | – |
| State | `src/lib/store` | engine |
| Persistence | `src/lib/storage` | idb-keyval |
| UI | `src/components`, `src/app` | store, engine (types + calls) |

The engine has **no React or DOM dependency**, so it runs in Node (API, tests) and in the browser.

## Adding a formatting option

1. Add the field to `FormattingTemplate` (`template/types.ts`) and give it a default in every preset (`template/presets.ts`). `validateTemplate` picks up new fields automatically, and imported JSON without the field gets the default.
2. Apply it in `formatter/` (respect `ooxml/order.ts` when inserting elements).
3. Add a control in `components/settings/*` (Quick settings for common options, Advanced/accordion for the rest).
4. Add a test in `tests/engine.test.ts` asserting the XML result **and** that integrity still passes.

## Adding a detection rule

Detection lives in `detection/detect.ts`. Return a `Candidate` with a `key` (numbering scheme) instead of a fixed level unless the evidence is authoritative (styles, outline level). The outline stack assigns levels. Always add `reasons`, because users see them in the paragraph inspector.

## Test fixtures

`src/lib/sample/builder.ts` creates `.docx` files from WordprocessingML strings (`p()`, `run()`, `table()`, `image()`, `sectPr()`, `hyperlink()`). The same builder produces the in-app sample document.

## Conventions
- Lengths in templates: **cm**. Spacing and font sizes: **pt**. Conversions live in `template/units.ts`.
- Never mutate the input buffer. `applyFormatting` copies it first, and there is a test for that.
- Do not log document content. API errors log only the error name and a truncated message.
