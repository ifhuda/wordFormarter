/**
 * Builds small but realistic .docx fixtures from raw WordprocessingML, so tests
 * do not depend on binary files checked into the repo.
 */
import JSZip from "jszip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface RunOpts {
  b?: boolean;
  i?: boolean;
  sz?: number; // pt
  font?: string;
  color?: string;
  caps?: boolean;
}
export interface POpts extends RunOpts {
  style?: string;
  jc?: "left" | "center" | "right" | "both";
  numId?: number;
  ilvl?: number;
  before?: number;
  after?: number;
  pageBreakBefore?: boolean;
  sectPr?: string;
  firstLine?: number;
}

export function rPr(o: RunOpts): string {
  let s = "";
  if (o.font) s += `<w:rFonts w:ascii="${o.font}" w:hAnsi="${o.font}" w:cs="${o.font}"/>`;
  if (o.b) s += "<w:b/>";
  if (o.i) s += "<w:i/>";
  if (o.caps) s += "<w:caps/>";
  if (o.color) s += `<w:color w:val="${o.color}"/>`;
  if (o.sz) s += `<w:sz w:val="${o.sz * 2}"/><w:szCs w:val="${o.sz * 2}"/>`;
  return s ? `<w:rPr>${s}</w:rPr>` : "";
}

export function run(text: string, o: RunOpts = {}): string {
  return `<w:r>${rPr(o)}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

export function p(text: string | string[], o: POpts = {}): string {
  let ppr = "";
  if (o.style) ppr += `<w:pStyle w:val="${o.style}"/>`;
  if (o.pageBreakBefore) ppr += "<w:pageBreakBefore/>";
  if (o.numId) ppr += `<w:numPr><w:ilvl w:val="${o.ilvl ?? 0}"/><w:numId w:val="${o.numId}"/></w:numPr>`;
  if (o.before !== undefined || o.after !== undefined)
    ppr += `<w:spacing w:before="${(o.before ?? 0) * 20}" w:after="${(o.after ?? 0) * 20}"/>`;
  if (o.firstLine) ppr += `<w:ind w:firstLine="${o.firstLine}"/>`;
  if (o.jc) ppr += `<w:jc w:val="${o.jc}"/>`;
  if (o.sectPr) ppr += o.sectPr;
  const runs = Array.isArray(text) ? text.join("") : run(text, o);
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${runs}</w:p>`;
}

export function sectPr(o: { landscape?: boolean; headerRId?: string; footerRId?: string; type?: string } = {}): string {
  const w = o.landscape ? 16838 : 11906;
  const h = o.landscape ? 11906 : 16838;
  return (
    `<w:sectPr>` +
    (o.headerRId ? `<w:headerReference w:type="default" r:id="${o.headerRId}"/>` : "") +
    (o.footerRId ? `<w:footerReference w:type="default" r:id="${o.footerRId}"/>` : "") +
    (o.type ? `<w:type w:val="${o.type}"/>` : "") +
    `<w:pgSz w:w="${w}" w:h="${h}"${o.landscape ? ' w:orient="landscape"' : ""}/>` +
    `<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>` +
    `</w:sectPr>`
  );
}

export function table(rows: string[][], o: { headerRow?: boolean } = {}): string {
  const cols = rows[0]?.length ?? 1;
  const grid = `<w:tblGrid>${Array.from({ length: cols }, () => `<w:gridCol w:w="${Math.floor(9000 / cols)}"/>`).join("")}</w:tblGrid>`;
  const trs = rows
    .map(
      (r, i) =>
        `<w:tr>${i === 0 && o.headerRow ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${r
          .map((c) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor(9000 / cols)}" w:type="dxa"/></w:tcPr>${p(c, { font: "Courier New", sz: 9 })}</w:tc>`)
          .join("")}</w:tr>`,
    )
    .join("");
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/></w:tblPr>${grid}${trs}</w:tbl>`;
}

export function image(rId: string, id = 1): string {
  return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="2743200" cy="1714500"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="img${id}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2743200" cy="1714500"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

export function hyperlink(rId: string, text: string): string {
  return `<w:hyperlink r:id="${rId}"><w:r><w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr><w:t>${esc(text)}</w:t></w:r></w:hyperlink>`;
}

/** Small placeholder diagram PNG (64×40) */
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAW0lEQVR42u3XsQnAMAwEQG3kUbK9SZktQqo4KwhcSOHg1UpcoeJjHGfrxDf38zYNAAAAAAAAQFXAvNJJ3d6yHwAAAOBXgFQVBADwxAAAAAAqJQAAAAAAQAFA6yyJZ0bR3rQt+AAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

const BASE_STYLES = `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style>`;

export const HEADING_STYLES = [1, 2, 3]
  .map(
    (n) =>
      `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:link w:val="Heading${n}Char"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:rFonts w:asciiTheme="majorHAnsi" w:hAnsiTheme="majorHAnsi"/><w:color w:val="2F5496" w:themeColor="accent1"/><w:sz w:val="${36 - n * 4}"/></w:rPr></w:style><w:style w:type="character" w:customStyle="1" w:styleId="Heading${n}Char"><w:name w:val="Heading ${n} Char"/><w:link w:val="Heading${n}"/><w:rPr><w:color w:val="2F5496"/></w:rPr></w:style>`,
  )
  .join("") +
  `<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="4472C4"/></w:pBdr></w:pPr><w:rPr><w:sz w:val="56"/></w:rPr></w:style>`;

const NUMBERING = `<w:numbering xmlns:w="${W}"><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val=""/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Symbol" w:hAnsi="Symbol" w:hint="default"/></w:rPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="o"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2)"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;

const THEME = `<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`;

export interface BuildOpts {
  body: string;
  headingStyles?: boolean;
  numbering?: boolean;
  images?: number;
  hyperlinks?: string[];
  header?: string; // text
  footer?: string;
  settingsExtra?: string;
  pages?: number;
}

export async function buildDocx(o: BuildOpts): Promise<Uint8Array> {
  const zip = new JSZip();
  const rels: string[] = [
    `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    `<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>`,
    `<Relationship Id="rIdTheme" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>`,
  ];
  const overrides: string[] = [
    `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>`,
    `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>`,
    `<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>`,
    `<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>`,
    `<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>`,
  ];
  if (o.numbering) {
    rels.push(`<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>`);
    overrides.push(`<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>`);
    zip.file("word/numbering.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${NUMBERING}`);
  }
  for (let i = 1; i <= (o.images ?? 0); i++) {
    rels.push(`<Relationship Id="rIdImg${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${i}.png"/>`);
    zip.file(`word/media/image${i}.png`, PNG);
  }
  (o.hyperlinks ?? []).forEach((url, i) =>
    rels.push(`<Relationship Id="rIdLink${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${esc(url)}" TargetMode="External"/>`),
  );
  for (const [kind, text] of [
    ["header", o.header],
    ["footer", o.footer],
  ] as const) {
    if (!text) continue;
    const tag = kind === "header" ? "hdr" : "ftr";
    zip.file(`word/${kind}1.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} xmlns:w="${W}" xmlns:r="${R}">${p(text)}</w:${tag}>`);
    rels.push(`<Relationship Id="rId${kind}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${kind}" Target="${kind}1.xml"/>`);
    overrides.push(`<Override PartName="/word/${kind}1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/>`);
  }

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>${overrides.join("")}</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
  );
  zip.file("docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">${o.pages ? `<Pages>${o.pages}</Pages>` : ""}<Application>Smart Word Formatter fixture</Application></Properties>`);
  zip.file("word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`);
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}" xmlns:r="${R}">${BASE_STYLES}${o.headingStyles ? HEADING_STYLES : ""}</w:styles>`,
  );
  zip.file("word/settings.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="${W}"><w:zoom w:percent="100"/>${o.settingsExtra ?? ""}<w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  zip.file("word/theme/theme1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${THEME}`);

  let body = o.body;
  if (!/<w:sectPr>(?![\s\S]*<w:p>)[\s\S]*$/.test(body)) {
    body += sectPr({ headerRId: o.header ? "rIdheader" : undefined, footerRId: o.footer ? "rIdfooter" : undefined });
  }
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><w:body>${body}</w:body></w:document>`,
  );
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

const LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.";

export const body = (n = 1, o: RunOpts & { jc?: POpts["jc"] } = {}) =>
  Array.from({ length: n }, (_, i) => p(`${LOREM} (${i + 1})`, { sz: 12, ...o })).join("");

/* ---------------------------- Scenarios ---------------------------- */

/** Indonesian thesis style: no heading styles, typed numbering, inconsistent fonts. */
export async function fixtureNoStyles() {
  return buildDocx({
    body:
      p("LAPORAN TAHUNAN", { b: true, sz: 18, jc: "center" }) +
      p("PT Contoh Sejahtera 2026", { sz: 13, jc: "center" }) +
      p("1. PENDAHULUAN", { b: true, sz: 14 }) +
      body(2) +
      p("1.1 Latar Belakang", { b: true, sz: 12 }) +
      body(2, { font: "Arial" }) +
      p("1.1.1 Tujuan", { b: true, i: true, sz: 12 }) +
      body(1) +
      p("1.2 Rumusan Masalah", { b: true, sz: 13, font: "Verdana" }) +
      body(1, { font: "Comic Sans MS" }) +
      p("2. METODOLOGI", { b: true, sz: 14 }) +
      body(1) +
      p("2.1 Metode Penelitian", { b: true, sz: 12 }) +
      body(2),
  });
}

export async function fixtureBab() {
  return buildDocx({
    body:
      p("BAB I", { b: true, sz: 14, jc: "center" }) +
      p("PENDAHULUAN", { b: true, sz: 14, jc: "center" }) +
      p("A. Latar Belakang", { b: true, sz: 12 }) +
      body(2) +
      p("B. Rumusan Masalah", { b: true, sz: 12 }) +
      body(1) +
      p("BAB II", { b: true, sz: 14, jc: "center", pageBreakBefore: true }) +
      p("TINJAUAN PUSTAKA", { b: true, sz: 14, jc: "center" }) +
      p("A. Landasan Teori", { b: true, sz: 12 }) +
      body(1) +
      p("1. Teori Pertama", { b: true, sz: 12 }) +
      body(1),
  });
}

export async function fixtureStyled() {
  return buildDocx({
    headingStyles: true,
    body:
      p("Annual Report", { style: "Title" }) +
      p("Introduction", { style: "Heading1" }) +
      body(2) +
      p("Background", { style: "Heading2" }) +
      p([run("Body with "), run("bold emphasis", { b: true }), run(" and "), run("red text", { color: "FF0000" }), run(".")]) +
      p("Detail", { style: "Heading3" }) +
      body(1) +
      p("Skipped level", { style: "Heading3" }) +
      body(1),
  });
}

export async function fixtureListsTablesImages() {
  return buildDocx({
    numbering: true,
    images: 2,
    hyperlinks: ["https://example.com"],
    body:
      p("Overview", { b: true, sz: 16 }) +
      body(1) +
      p("First bullet", { numId: 1, ilvl: 0 }) +
      p("Nested bullet", { numId: 1, ilvl: 1 }) +
      p("Second bullet", { numId: 1, ilvl: 0 }) +
      p("Step one", { numId: 2 }) +
      p("Step two", { numId: 2 }) +
      p("Sub step", { numId: 2, ilvl: 1 }) +
      image("rIdImg1", 1) +
      p("Gambar 1. Diagram arsitektur sistem", { i: true, sz: 9 }) +
      table([
        ["Nama", "Nilai", "Keterangan"],
        ["Alpha", "10", "Baik"],
        ["Beta", "20", "Cukup"],
      ]) +
      p("Tabel 1. Ringkasan nilai") +
      p([run("See "), hyperlink("rIdLink1", "example.com"), run(" for details.")]) +
      image("rIdImg2", 2) +
      body(1),
  });
}

export async function fixtureSections() {
  return buildDocx({
    header: "Company Confidential",
    footer: "Footer text",
    body:
      p("Portrait section", { b: true, sz: 14 }) +
      body(2) +
      p("", { sectPr: sectPr({ type: "nextPage", headerRId: "rIdheader", footerRId: "rIdfooter" }) }) +
      p("Landscape section", { b: true, sz: 14 }) +
      body(1) +
      p([run("Before page break"), `<w:r><w:br w:type="page"/></w:r>`, run("After page break")]) +
      p("", { sectPr: sectPr({ landscape: true, type: "nextPage" }) }) +
      p("Back to portrait", { b: true, sz: 14 }) +
      body(1) +
      sectPr({ headerRId: "rIdheader", footerRId: "rIdfooter" }),
  });
}

export async function fixtureLong(chapters = 30) {
  let b = p("Technical Manual", { b: true, sz: 20, jc: "center" });
  for (let c = 1; c <= chapters; c++) {
    b += p(`${c}. CHAPTER ${c}`, { b: true, sz: 14 });
    for (let s = 1; s <= 3; s++) {
      b += p(`${c}.${s} Section ${s}`, { b: true, sz: 12 });
      b += body(3);
    }
  }
  return buildDocx({ body: b, pages: chapters * 3 });
}

/** Demo document used by "Try a sample document": deliberately messy. */
export async function sampleDocument(): Promise<Uint8Array> {
  const para = (t: string, o: RunOpts & { jc?: POpts["jc"] } = {}) => p(t, { sz: 11, ...o });
  return buildDocx({
    numbering: true,
    images: 1,
    hyperlinks: ["https://example.com/standar-dokumen"],
    header: "Draft — internal",
    body:
      p("LAPORAN IMPLEMENTASI SISTEM", { b: true, sz: 20, jc: "center", font: "Georgia" }) +
      p("Divisi Teknologi Informasi — Tahun Anggaran 2026", { sz: 12, jc: "center", i: true }) +
      p("1. PENDAHULUAN", { b: true, sz: 14, font: "Verdana" }) +
      para("Dokumen ini menjelaskan hasil implementasi sistem baru di seluruh kantor cabang. Format dokumen sengaja dibuat tidak konsisten: beberapa paragraf memakai font berbeda, ukuran berbeda, dan judul yang hanya ditebalkan tanpa style Heading.", { font: "Calibri" }) +
      para("Paragraf ini memakai Times New Roman 12 pt sementara paragraf lain memakai Calibri 11 pt. Smart Word Formatter akan menyeragamkan semuanya sesuai template tanpa mengubah satu kata pun.", { font: "Times New Roman", sz: 12 }) +
      p("1.1 Latar Belakang", { b: true, sz: 12 }) +
      para("Kebutuhan akan standar dokumen muncul karena setiap tim memakai gaya penulisan sendiri. Hasilnya, laporan sulit dibaca dan sulit digabungkan menjadi satu dokumen induk.") +
      p("1.1.1 Tujuan", { b: true, i: true, sz: 12 }) +
      p("Menyeragamkan font dan ukuran huruf", { numId: 1 }) +
      p("Membangun struktur heading yang benar", { numId: 1 }) +
      p("Menyiapkan daftar isi otomatis", { numId: 1 }) +
      p("1.2 Ruang Lingkup", { b: true, sz: 13, font: "Arial" }) +
      p([run("Ruang lingkup mencakup "), run("seluruh kantor cabang", { b: true }), run(" dan "), run("pusat data utama", { i: true }), run(". Referensi standar: "), hyperlink("rIdLink1", "example.com/standar-dokumen"), run(".")]) +
      p("2. METODOLOGI", { b: true, sz: 14 }) +
      para("Implementasi dilakukan bertahap dalam tiga gelombang. Setiap gelombang diawali uji coba di satu lokasi sebelum diterapkan ke lokasi lain.") +
      p("Tahapan Pelaksanaan", { b: true, sz: 11 }) +
      para("Tahapan di bawah ini adalah judul yang hanya ditebalkan (bukan style Heading) — sistem mendeteksinya dari pola visual.") +
      p("Persiapan dan survei lokasi", { numId: 2 }) +
      p("Instalasi perangkat", { numId: 2 }) +
      p("Pengujian dan serah terima", { numId: 2 }) +
      table([
        ["Gelombang", "Lokasi", "Status"],
        ["I", "Jakarta, Bandung", "Selesai"],
        ["II", "Surabaya, Semarang", "Selesai"],
        ["III", "Medan, Makassar", "Berjalan"],
      ]) +
      p("Tabel 1. Jadwal implementasi per gelombang", { sz: 9, i: true }) +
      image("rIdImg1", 1) +
      p("Gambar 1. Ilustrasi topologi", { sz: 9 }) +
      p("3. HASIL DAN PEMBAHASAN", { b: true, sz: 14, font: "Verdana" }) +
      para("Seluruh lokasi gelombang I dan II telah beroperasi normal. Gelombang III dijadwalkan selesai pada kuartal berikutnya.", { font: "Cambria" }) +
      p("3.1 Kendala", { b: true, sz: 12 }) +
      para("Kendala utama adalah keterlambatan pengiriman perangkat dan perbedaan standar dokumentasi antar tim.") +
      p("4. KESIMPULAN", { b: true, sz: 14 }) +
      para("Standarisasi format dokumen mempercepat proses review dan konsolidasi laporan.") +
      p("Jakarta, 2 Desember 2026", { jc: "right", sz: 11 }),
  });
}
