/**
 * Writes formatted outputs to $SWF_EXPORT_DIR so they can be opened in Word /
 * LibreOffice for manual or scripted verification:
 *   SWF_EXPORT_DIR=/tmp/out SWF_INPUT_DIR=/path/to/docx npx vitest run tests/export.test.ts
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { applyFormatting, cloneTemplate, parseDocx, PRESETS, resolveRoles } from "../src/lib/engine";
import { sampleDocument } from "../src/lib/sample/builder";
import { fixtureBab, fixtureListsTablesImages, fixtureLong, fixtureNoStyles, fixtureSections, fixtureStyled } from "./fixtures/builder";

const OUT = process.env.SWF_EXPORT_DIR;
const IN = process.env.SWF_INPUT_DIR;

describe.skipIf(!OUT)("export outputs", () => {
  it("writes fixtures × presets", async () => {
    fs.mkdirSync(OUT!, { recursive: true });
    const inputs: Array<[string, Uint8Array]> = [
      ["no-styles", await fixtureNoStyles()],
      ["bab", await fixtureBab()],
      ["styled", await fixtureStyled()],
      ["lists-tables-images", await fixtureListsTablesImages()],
      ["sections", await fixtureSections()],
      ["long", await fixtureLong(20)],
      ["sample", await sampleDocument()],
    ];
    if (IN) {
      for (const f of fs.readdirSync(IN).filter((x) => x.endsWith(".docx"))) {
        inputs.push([f.replace(/\.docx$/, ""), new Uint8Array(fs.readFileSync(path.join(IN, f)))]);
      }
    }
    const summary: string[] = [];
    for (const [name, bytes] of inputs) {
      fs.writeFileSync(path.join(OUT!, `${name}__original.docx`), bytes);
      const m = await parseDocx(bytes, name);
      summary.push(`${name}: ` + m.paragraphs.filter((p) => p.features.length).map((p) => `[${p.detected.role}] ${p.text.slice(0, 40)}`).join(" | "));
      for (const preset of PRESETS) {
        const t = cloneTemplate(preset);
        if (preset.id === "business-report") {
          t.headerFooter.mode = "replace";
          t.headerFooter.headerText = "Smart Word Formatter";
          t.list.headingNumbering = "decimal";
        }
        const { bytes: out, report } = await applyFormatting(bytes, resolveRoles(m, {}), t);
        expect(report.integrity.ok).toBe(true);
        fs.writeFileSync(path.join(OUT!, `${name}__${preset.id}.docx`), out);
      }
    }
    fs.writeFileSync(path.join(OUT!, "detection.txt"), summary.join("\n\n"));
  });
});
