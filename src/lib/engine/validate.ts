export const MAX_FILE_BYTES = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB ?? 25) * 1024 * 1024;
export const MAX_BATCH_FILES = Number(process.env.NEXT_PUBLIC_MAX_BATCH_FILES ?? 20);

export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export interface FileCheck {
  ok: boolean;
  error?: string;
}

/** Cheap pre-checks before the archive is opened (extension, MIME, size, magic bytes). */
export function precheckFile(name: string, size: number, type: string, head?: Uint8Array): FileCheck {
  if (!/\.docx$/i.test(name)) {
    if (/\.doc$/i.test(name)) return { ok: false, error: "Legacy .doc files are not supported. Open it in Word and save as .docx." };
    if (/\.docm$/i.test(name)) return { ok: false, error: "Macro-enabled .docm files are rejected for safety. Save as .docx." };
    return { ok: false, error: "Only .docx files are accepted." };
  }
  // Browsers sometimes report "" or application/octet-stream / zip for docx
  const okTypes = ["", DOCX_MIME, "application/octet-stream", "application/zip", "application/x-zip-compressed"];
  if (type && !okTypes.includes(type)) return { ok: false, error: `Unexpected file type "${type}".` };
  if (size === 0) return { ok: false, error: "The file is empty." };
  if (size > MAX_FILE_BYTES) return { ok: false, error: `File is larger than ${Math.round(MAX_FILE_BYTES / 1024 / 1024)} MB.` };
  if (head && head.length >= 2 && !(head[0] === 0x50 && head[1] === 0x4b)) {
    if (head[0] === 0xd0 && head[1] === 0xcf) return { ok: false, error: "This file is password-protected or a legacy Word file." };
    return { ok: false, error: "The file is corrupt or not a real .docx (ZIP signature missing)." };
  }
  return { ok: true };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
