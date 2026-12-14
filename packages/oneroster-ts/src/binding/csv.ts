import type { Issue } from "./diagnostics.js";

export const invalidText = /[\r\ud800-\udfff]/u;
export const metadataKey = /^metadata\.[^\r\n]+$/;
export interface CsvRow {
  record: number;
  values: Record<string, string>;
}

interface HeaderOptions {
  metadata: boolean;
  allowUnorderedHeaders: boolean;
}

function checkHeader(header: string[], expected: string[], issue: Issue, options: HeaderOptions) {
  const names = new Set(header);
  const reordered = expected.some((field, index) => header[index] !== field);
  const extra = header.slice(expected.length);
  if (
    names.size !== header.length ||
    extra.some(key => !options.metadata || !metadataKey.test(key)) ||
    (reordered && !options.allowUnorderedHeaders) ||
    expected.some(field => !names.has(field))
  ) {
    issue("invalid_header", "Expected unique, ordered OneRoster columns.", 1);
    return false;
  }
  if (reordered) {
    issue(
      "unordered_headers",
      "Columns are out of OneRoster order. Values were matched by header name.",
      1,
      undefined,
      "warning"
    );
  }
  return true;
}

export function readCsv(content: string | Uint8Array, expected: string[], issue: Issue, options: HeaderOptions) {
  let text: string;
  try {
    text =
      typeof content === "string"
        ? content.replace(/^\ufeff/, "")
        : new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    issue("invalid_utf8", "Expected UTF-8 encoded CSV.");
    return [];
  }
  if (/[\ud800-\udfff]/u.test(text)) {
    issue("invalid_utf8", "Expected well-formed Unicode text.");
    return [];
  }
  const rows: CsvRow[] = [];
  let header: string[] = [];
  let cells: string[] = [];
  let cell = "";
  let record = 1;
  let quoted = false;
  let closed = false;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === undefined) {
        issue("invalid_quote", "Missing closing quote.", record);
        return rows;
      }
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        if (char === "\r") issue("invalid_character", "Carriage return inside a field.", record);
        cell += char;
      }
    } else if (char === "," || char === "\n" || char === "\r" || char === undefined) {
      if (char === undefined && record > 1 && !cells.length && !cell && !closed) break;
      cells.push(cell);
      cell = "";
      closed = false;
      if (char === ",") continue;
      if (char === "\r" && text[i + 1] === "\n") i++;
      if (record === 1) {
        header = cells;
        if (!checkHeader(header, expected, issue, options)) return [];
      } else if (cells.length !== header.length) {
        issue("invalid_width", "Record width differs from header.", record);
      } else {
        rows.push({ record, values: Object.fromEntries(header.map((key, index) => [key, cells[index]!])) });
      }
      record++;
      cells = [];
    } else if (closed || (char === '"' && cell)) {
      issue("invalid_quote", "Unexpected quote or text after closing quote.", record);
      return rows;
    } else if (char === '"') {
      quoted = true;
    } else {
      cell += char;
    }
  }
  if (record === 2) issue("empty_file", "A supplied CSV requires at least one data row.");
  return rows;
}

export function stringifyCsv(headers: string[], rows: readonly Record<string, unknown>[]): string {
  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(headers.map((header) => escapeCell(row[header] ?? "")).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

function escapeCell(value: unknown): string {
  const stringValue = Array.isArray(value) ? value.join(",") : String(value ?? "");
  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replaceAll('"', '""')}"`;
  }
  return stringValue;
}
