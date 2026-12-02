"use client";
import type { FormattingTemplate } from "@/lib/engine/template/types";
import { downloadBlob } from "@/lib/utils";

export function exportTemplate(t: FormattingTemplate) {
  const json = JSON.stringify(
    { kind: "smart-word-formatter/template", schemaVersion: 1, exportedAt: new Date().toISOString(), template: t },
    null,
    2,
  );
  downloadBlob(
    new Blob([json], { type: "application/json" }),
    `${t.name.replace(/[^\w\- ]+/g, "").trim() || "template"}.swf-template.json`,
  );
}
