import type { ValidationError } from "./types.js";

export interface ParsedCsv {
  /** Header row as it appeared in the CSV. */
  headers: string[];
  /** Data rows keyed by header name. */
  rows: Record<string, string>[];
  /** Structural CSV errors found while parsing. */
  errors: ValidationError[];
}

/**
 * Parse CSV text into header-keyed row objects.
 *
 * This parser handles RFC-style quoted cells and records header/order errors
 * when expectedHeaders are supplied.
 *
 * @param text CSV text.
 * @param file File name used in validation errors.
 * @param expectedHeaders Optional required header order.
 */
export function parseCsv(text: string, file: string, expectedHeaders?: string[]): ParsedCsv {
  const records = parseRecords(text);
  const headers = records[0] ?? [];
  const rows: Record<string, string>[] = [];
  const errors: ValidationError[] = [];

  if (expectedHeaders) {
    const sameLength = headers.length === expectedHeaders.length;
    const sameOrder = sameLength && headers.every((header, index) => header === expectedHeaders[index]);
    if (!sameOrder) {
      errors.push({
        file,
        code: "invalid_header",
        message: `Expected headers ${expectedHeaders.join(",")} but received ${headers.join(",")}`
      });
    }
  }

  for (let index = 1; index < records.length; index += 1) {
    const record = records[index];
    if (!record || (record.length === 1 && record[0] === "")) {
      continue;
    }
    if (record.length !== headers.length) {
      errors.push({
        file,
        row: index + 1,
        code: "invalid_column_count",
        message: `Expected ${headers.length} columns but received ${record.length}`
      });
      continue;
    }
    rows.push(Object.fromEntries(headers.map((header, columnIndex) => [header, record[columnIndex] ?? ""])));
  }

  return { headers, rows, errors };
}

/**
 * Serialize header-keyed row objects to CSV text.
 *
 * Cells containing commas, quotes, or newlines are quoted and escaped.
 *
 * @param headers Headers to write, in order.
 * @param rows Row objects to serialize.
 */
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

function parseRecords(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (inQuotes) {
      // A doubled quote inside a quoted cell represents one literal quote.
      if (char === '"' && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r") {
      if (next === "\n") {
        index += 1;
      }
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    records.push(row);
  }

  return records;
}
