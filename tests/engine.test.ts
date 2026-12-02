import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  applyFormatting,
  autoFixPlan,
  cloneTemplate,
  fixHierarchy,
  getPreset,
  inspectDocument,
  parseDocx,
  PRESETS,
  resolveRoles,
  validateTemplate,
  DocxError,
  type DocumentModel,
} from "../src/lib/engine";
import {
  buildDocx,
  fixtureBab,
  fixtureListsTablesImages,
  fixtureLong,
  fixtureNoStyles,
  fixtureSections,
  fixtureStyled,
  p,
} from "./fixtures/builder";

const roleOf = (m: DocumentModel, startsWith: string) =>
  m.paragraphs.find((x) => x.text.trim().startsWith(startsWith))?.detected.role;

async function docXml(bytes: Uint8Array, part = "word/document.xml") {
  const z = await JSZip.loadAsync(bytes);
  return (await z.file(part)!.async("string")) as string;
}

const pro = getPreset("professional-standard")!;

describe("parsing & validation", () => {
  it("rejects non-zip and macro files", async () => {
    await expect(parseDocx(new TextEncoder().encode("hello world"))).rejects.toBeInstanceOf(DocxError);
    const z = new JSZip();
    z.file("[Content_Types].xml", "<Types/>");
    z.file("word/vbaProject.bin", "x");
    z.file("word/document.xml", "<w:document/>");
    const bytes = await z.generateAsync({ type: "uint8array" });
    await expect(parseDocx(bytes)).rejects.toThrow();
  });

  it("collects stats and sections", async () => {
    const m = await parseDocx(await fixtureListsTablesImages(), "lists.docx");
    expect(m.stats.tables).toBe(1);
    expect(m.stats.images).toBe(2);
    expect(m.stats.hyperlinks).toBe(1);
    expect(m.stats.lists).toBe(6);
    expect(m.sections).toHaveLength(1);
    expect(m.sections[0].paperSize).toBe("A4");
  });

  it("reads mixed orientation sections", async () => {
    const m = await parseDocx(await fixtureSections());
    expect(m.sections.map((s) => s.orientation)).toEqual(["portrait", "landscape", "portrait"]);
    expect(m.warnings.join(" ")).toMatch(/portrait and landscape/);
  });
});

describe("heading detection", () => {
  it("detects typed numbering hierarchy without styles", async () => {
    const m = await parseDocx(await fixtureNoStyles());
    expect(roleOf(m, "LAPORAN TAHUNAN")).toBe("title");
    expect(roleOf(m, "PT Contoh")).toBe("subtitle");
    expect(roleOf(m, "1. PENDAHULUAN")).toBe("heading1");
    expect(roleOf(m, "1.1 Latar")).toBe("heading2");
    expect(roleOf(m, "1.1.1 Tujuan")).toBe("heading3");
    expect(roleOf(m, "1.2 Rumusan")).toBe("heading2");
    expect(roleOf(m, "2. METODOLOGI")).toBe("heading1");
    expect(roleOf(m, "2.1 Metode")).toBe("heading2");
    expect(roleOf(m, "Lorem")).toBe("normal");
  });

  it("detects BAB / chapter-name / A. / 1. structure", async () => {
    const m = await parseDocx(await fixtureBab());
    expect(roleOf(m, "BAB I")).toBe("heading1");
    expect(roleOf(m, "PENDAHULUAN")).toBe("heading1");
    expect(roleOf(m, "A. Latar")).toBe("heading2");
    expect(roleOf(m, "B. Rumusan")).toBe("heading2");
    expect(roleOf(m, "BAB II")).toBe("heading1");
    expect(roleOf(m, "TINJAUAN")).toBe("heading1");
    expect(roleOf(m, "1. Teori")).toBe("heading3");
  });

  it("trusts Word styles", async () => {
    const m = await parseDocx(await fixtureStyled());
    expect(roleOf(m, "Annual Report")).toBe("title");
    expect(roleOf(m, "Introduction")).toBe("heading1");
    expect(roleOf(m, "Background")).toBe("heading2");
    expect(roleOf(m, "Detail")).toBe("heading3");
    expect(m.paragraphs.find((x) => x.text === "Introduction")!.detected.confidence).toBeGreaterThan(0.9);
  });

  it("keeps Word lists, captions and figures", async () => {
    const m = await parseDocx(await fixtureListsTablesImages());
    expect(roleOf(m, "First bullet")).toBe("list");
    expect(roleOf(m, "Step one")).toBe("list");
    expect(roleOf(m, "Gambar 1.")).toBe("caption");
    expect(roleOf(m, "Tabel 1.")).toBe("caption");
    expect(roleOf(m, "Overview")).toBe("heading1");
    expect(m.paragraphs.filter((x) => x.detected.role === "figure")).toHaveLength(2);
  });

  it("does not turn a run of short bold numbered items into headings", async () => {
    const bytes = await buildDocx({
      body:
        p("1. Satu", { b: true }) + p("2. Dua", { b: true }) + p("3. Tiga", { b: true }) + p("Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore."),
    });
    const m = await parseDocx(bytes);
    expect(roleOf(m, "1. Satu")).toBe("list");
    expect(roleOf(m, "2. Dua")).toBe("list");
  });
});

describe("inspection", () => {
  it("flags hierarchy skips and fixes them", async () => {
    const bytes = await buildDocx({
      headingStyles: true,
      body: p("A", { style: "Heading1" }) + p("B", { style: "Heading3" }) + p("text body here"),
    });
    const m = await parseDocx(bytes);
    const roles = resolveRoles(m, {});
    const issues = inspectDocument(m, roles);
    expect(issues.some((i) => i.type === "hierarchy-skip")).toBe(true);
    expect(autoFixPlan(issues)[0].role).toBe("heading2");
    const fixed = fixHierarchy(m, roles);
    expect(fixed[1]).toBe("heading2");
  });

  it("flags font inconsistencies", async () => {
    const m = await parseDocx(await fixtureNoStyles());
    const issues = inspectDocument(m, resolveRoles(m, {}));
    expect(issues.some((i) => i.type === "font-mismatch")).toBe(true);
  });
});

describe("formatting engine", () => {
  const scenarios: Array<[string, () => Promise<Uint8Array>]> = [
    ["no heading styles", fixtureNoStyles],
    ["BAB structure", fixtureBab],
    ["styled headings", fixtureStyled],
    ["lists, tables, images", fixtureListsTablesImages],
    ["sections & breaks", fixtureSections],
    ["long document", () => fixtureLong(40)],
  ];

  for (const [name, make] of scenarios) {
    for (const preset of PRESETS) {
      it(`${name} × ${preset.name}: preserves content and stays valid`, async () => {
        const input = await make();
        const original = input.slice();
        const m = await parseDocx(input);
        const { bytes, report } = await applyFormatting(input, resolveRoles(m, {}), preset);
        expect(report.integrity.ok).toBe(true);
        // original buffer untouched
        expect(Buffer.from(input).equals(Buffer.from(original))).toBe(true);
        const again = await parseDocx(bytes);
        expect(again.paragraphs.map((x) => x.text)).toEqual(m.paragraphs.map((x) => x.text));
        expect(again.stats.tables).toBe(m.stats.tables);
        expect(again.stats.images).toBe(m.stats.images);
        expect(again.sections.length).toBe(m.sections.length);
      });
    }
  }

  it("is idempotent: re-applying produces the same structure", async () => {
    const input = await fixtureNoStyles();
    const m1 = await parseDocx(input);
    const r1 = await applyFormatting(input, resolveRoles(m1, {}), pro);
    const m2 = await parseDocx(r1.bytes);
    // After formatting, headings are real Word styles
    expect(m2.paragraphs.map((x) => x.detected.role)).toEqual(m1.paragraphs.map((x) => x.detected.role));
    expect(m2.paragraphs.filter((x) => x.detected.source === "style").length).toBeGreaterThan(5);
    const r2 = await applyFormatting(r1.bytes, resolveRoles(m2, {}), pro);
    expect(await docXml(r2.bytes)).toBe(await docXml(r1.bytes));
  });

  it("writes template values into styles and page setup", async () => {
    const input = await fixtureNoStyles();
    const m = await parseDocx(input);
    const academic = getPreset("academic-formal")!;
    const { bytes } = await applyFormatting(input, resolveRoles(m, {}), academic);
    const styles = await docXml(bytes, "word/styles.xml");
    expect(styles).toMatch(/w:styleId="Heading1"/);
    expect(styles).toMatch(/w:ascii="Times New Roman"/);
    expect(styles).toMatch(/<w:sz w:val="28"\/>/); // H1 14pt
    const doc = await docXml(bytes);
    expect(doc).toMatch(/<w:pStyle w:val="Heading2"\/>/);
    expect(doc).toMatch(/w:left="2268"/); // 4 cm left margin
    expect(doc).not.toMatch(/Comic Sans/); // direct fonts removed
    const m2 = await parseDocx(bytes);
    const body = m2.paragraphs.find((x) => x.text.startsWith("Lorem"))!;
    expect(body.features.fontFamily).toBe("Times New Roman");
    expect(body.features.fontSize).toBe(12);
    expect(body.features.alignment).toBe("justify");
    expect(body.features.firstLine).toBeCloseTo(1.27, 1);
    const h1 = m2.paragraphs.find((x) => x.text.startsWith("1. PENDAHULUAN"))!;
    expect(h1.features.firstLine).toBe(0); // headings must not inherit the body first-line indent
  });

  it("keeps emphasis and coloured words in body text", async () => {
    const input = await fixtureStyled();
    const m = await parseDocx(input);
    const { bytes } = await applyFormatting(input, resolveRoles(m, {}), pro);
    const doc = await docXml(bytes);
    expect(doc).toMatch(/<w:b\/>[\s\S]*bold emphasis/);
    expect(doc).toMatch(/FF0000/);
  });

  it("honours user overrides", async () => {
    const input = await fixtureNoStyles();
    const m = await parseDocx(input);
    const idx = m.paragraphs.find((x) => x.text.startsWith("1.1.1"))!.index;
    const roles = resolveRoles(m, { [idx]: "normal" });
    const { bytes } = await applyFormatting(input, roles, pro);
    const m2 = await parseDocx(bytes);
    expect(m2.paragraphs[idx].styleId).toBeNull();
  });

  it("keeps mixed orientation and preserves headers unless replaced", async () => {
    const input = await fixtureSections();
    const m = await parseDocx(input);
    const { bytes } = await applyFormatting(input, resolveRoles(m, {}), pro);
    const m2 = await parseDocx(bytes);
    expect(m2.sections.map((s) => s.orientation)).toEqual(["portrait", "landscape", "portrait"]);
    expect(m2.sections.every((s) => s.margins.left === 2.54)).toBe(true);
    expect(m2.sections[0].hasHeader).toBe(true);
    expect(m2.stats.pageBreaks).toBe(m.stats.pageBreaks);

    const t = cloneTemplate(pro);
    t.page.keepMixedOrientation = false;
    t.headerFooter = {
      ...t.headerFooter,
      mode: "replace",
      headerText: "Smart Report",
      differentFirstPage: true,
      differentOddEven: true,
      pageNumber: { enabled: true, position: "footer", alignment: "center", format: "page-n-of-N" },
    };
    const r = await applyFormatting(input, resolveRoles(m, {}), t);
    const z = await JSZip.loadAsync(r.bytes);
    const hdr = await z.file(r.report.headerFooterParts.find((x) => x.includes("header"))!)!.async("string");
    expect(hdr).toContain("Smart Report");
    const ftrs = await Promise.all(r.report.headerFooterParts.filter((x) => x.includes("footer")).map((f) => z.file(f)!.async("string")));
    expect(ftrs.some((f) => f.includes("NUMPAGES"))).toBe(true);
    expect(await docXml(r.bytes, "word/settings.xml")).toContain("evenAndOddHeaders");
    expect(await docXml(r.bytes, "[Content_Types].xml")).toContain("swf_header1.xml");
    const m3 = await parseDocx(r.bytes);
    expect(m3.sections.every((s) => s.orientation === "portrait")).toBe(true);
    expect(m3.sections[0].titlePage).toBe(true);
  });

  it("formats tables and keeps list numbering", async () => {
    const input = await fixtureListsTablesImages();
    const m = await parseDocx(input);
    const t = cloneTemplate(pro);
    t.list.bulletChar = "➢";
    t.list.indentPerLevel = 0.75;
    const { bytes, report } = await applyFormatting(input, resolveRoles(m, {}), t);
    expect(report.tablesFormatted).toBe(1);
    expect(report.listLevelsAdjusted).toBeGreaterThan(0);
    const doc = await docXml(bytes);
    expect(doc).toMatch(/<w:tblHeader\/>/);
    expect(doc).toMatch(/w:fill="D9E2F3"/);
    expect(doc).toMatch(/<w:tblW w:w="5000" w:type="pct"\/>/);
    expect(doc).not.toMatch(/Courier New/);
    expect((doc.match(/<w:numPr>/g) ?? []).length).toBe(6);
    const num = await docXml(bytes, "word/numbering.xml");
    expect(num).toContain("➢");
  });

  it("adds automatic heading numbering when asked", async () => {
    const input = await fixtureStyled();
    const m = await parseDocx(input);
    const t = cloneTemplate(pro);
    t.list.headingNumbering = "decimal";
    const { bytes } = await applyFormatting(input, resolveRoles(m, {}), t);
    const num = await docXml(bytes, "word/numbering.xml");
    expect(num).toContain('w:val="%1.%2"');
    expect(await docXml(bytes, "[Content_Types].xml")).toContain("numbering.xml");
  });
});

describe("templates", () => {
  it("validates imported JSON and fills missing keys", () => {
    const { template, errors } = validateTemplate({ name: "Mine", styles: { normal: { fontSize: 13 } } });
    expect(errors).toEqual([]);
    expect(template!.styles.normal.fontSize).toBe(13);
    expect(template!.styles.heading1.fontSize).toBe(16);
    const bad = validateTemplate({ name: "Bad", styles: { normal: { fontSize: "big" } } });
    expect(bad.template).toBeNull();
    expect(bad.errors[0]).toMatch(/fontSize/);
  });
});
