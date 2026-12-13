import { unzipSync, zipSync, strToU8 } from "fflate";
import { decodeRow, encodeRow } from "./codec.js";
import { Records, indexSnapshot, type ReceiverSnapshot } from "./records.js";
import { readCsv, metadataKey, stringifyCsv } from "./csv.js";
import {
  schemas,
  type DataFilename,
  type ParsedFileSet,
  type AuthoredFileSet,
  type SupportedFile,
  type Kind
} from "./schema.js";
import { Report, type CsvResult, type CsvValidation } from "./diagnostics.js";
import { checkInventory, filenames, readManifest, makeManifest } from "./manifest.js";

export type {
  CsvManifest,
  ParsedFileSet,
  AuthoredFileSet,
  RecordId,
  DataFilename,
  Mode,
  Kind
} from "./schema.js";
export type { Diagnostic, CsvValidation, CsvResult } from "./diagnostics.js";

export type { ReceiverSnapshot } from "./records.js";

export interface NamedCsv {
  name: string;
  content: string | Uint8Array;
}

export interface ZipUpload {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type CsvInput = readonly NamedCsv[] | Uint8Array | ArrayBuffer;

export interface BindingOptions {
  version: "1.2";
  /** Index known records at configuration time to check external Delta references. */
  receiverSnapshot?: ReceiverSnapshot;
  requiredFiles?: readonly DataFilename[];
}

interface ParseOptions {
  /** Retain the manifest and data files as ordered headers and string cells alongside typed records. */
  includeCsv?: boolean;
}

type WrittenCsv = { name: string; content: string };

export interface CsvBinding<Path extends string = never> {
  /** Read named UTF-8 CSVs, ZIP bytes, or a Node ZIP or directory path. Returns the typed file set and warnings on success, or diagnostics alone on failure. */
  parse(input: CsvInput | Path, options?: ParseOptions): CsvResult<ParsedFileSet>;
  /** Read a ZIP Blob or File asynchronously. Resolves with the typed file set or diagnostics on failure. */
  parse(input: ZipUpload, options?: ParseOptions): Promise<CsvResult<ParsedFileSet>>;
  /** Check an upload, Node path or authored file set. Returns validity and diagnostics, including any warnings. */
  validate(input: CsvInput | Path | AuthoredFileSet): CsvValidation;
  /** Check a ZIP Blob or File asynchronously. Resolves with validity and diagnostics even on read failure. */
  validate(input: ZipUpload): Promise<CsvValidation>;
  /** Validate authored or parsed records and emit named CSVs with a derived manifest. Errors prevent all output. */
  write(input: AuthoredFileSet): CsvResult<WrittenCsv[]>;
  /** Validate authored or parsed records and emit a ZIP with a derived manifest. Errors prevent all output. */
  write(input: AuthoredFileSet, format: "zip"): CsvResult<Uint8Array>;
}

function unzip(input: Uint8Array | ArrayBuffer): NamedCsv[] {
  const names: string[] = [];
  const extracted = new Set<string>();
  const files = unzipSync(input instanceof Uint8Array ? input : new Uint8Array(input), {
    filter({ name }) {
      // Keep the entire inventory, but never let fflate overwrite a previous entry.
      names.push(name);
      if (extracted.has(name) || (name !== "manifest.csv" && !filenames.has(name))) return false;
      extracted.add(name);
      return true;
    }
  });
  return names.map((name) => ({ name, content: extracted.has(name) ? files[name]! : "" }));
}

function supported(name: string): name is SupportedFile {
  return Object.hasOwn(schemas, name);
}

/** Configure OneRoster 1.2 operations and optional required filenames. Unsupported versions throw a RangeError. */
export function configure(config: BindingOptions): CsvBinding;
export function configure(config: BindingOptions, readPath: (path: string) => CsvInput): CsvBinding<string>;
export function configure(config: BindingOptions, readPath?: (path: string) => CsvInput): CsvBinding<string> {
  if (config.version !== "1.2") throw new RangeError("Expected OneRoster version 1.2.");
  const receiver = config.receiverSnapshot && indexSnapshot(config.receiverSnapshot);
  const required = config.requiredFiles ?? [];

  const referenceCheck = receiver ? "receiver" : "standalone";

  function failure(code: string, message: string, file: string): CsvResult<never> {
    return { valid: false, diagnostics: [{ severity: "error", code, message, file }], referenceCheck };
  }

  function invalidZip() {
    return failure("invalid_zip", "Could not read the ZIP archive.", "archive.zip");
  }

  function parse(input: ZipUpload, options?: ParseOptions): Promise<CsvResult<ParsedFileSet>>;
  function parse(input: CsvInput | string, options?: ParseOptions): CsvResult<ParsedFileSet>;
  function parse(input: CsvInput | string | ZipUpload, options?: ParseOptions) {
    if (typeof input === "string") {
      const file = input.split(/[/\\]/).pop() || ".";
      if (!readPath) return failure("read_error", "Paths require Node.", file);
      try {
        input = readPath(input);
      } catch {
        return failure("read_error", "Could not read the ZIP or directory.", file);
      }
    }
    if ("arrayBuffer" in input) return input.arrayBuffer().then((bytes) => parse(bytes, options), invalidZip);
    let entries: readonly NamedCsv[];
    try {
      entries = input instanceof Uint8Array || input instanceof ArrayBuffer ? unzip(input) : input;
    } catch {
      return invalidZip();
    }
    const report = new Report(referenceCheck);
    const files: ParsedFileSet["files"] = {};
    const records = new Records(report);
    const names = new Set<string>();
    const preview: ParsedFileSet["csv"] = options?.includeCsv ? [] : undefined;
    let manifest;
    for (const { name, content } of entries) {
      const issue = report.file(name);
      if (names.has(name)) {
        issue("duplicate_file", "Duplicate filename.");
        continue;
      }
      names.add(name);
      function read(expected: string[], metadata = true) {
        const rows = readCsv(content, expected, issue, metadata);
        if (preview && rows.length) {
          preview.push({
            name,
            headers: Object.keys(rows[0]!.values),
            rows: rows.map(({ values }) => Object.values(values))
          });
        }
        return rows;
      }
      if (/[/\\]/.test(name)) {
        issue("nested_file", "Files must be at the root.");
      } else if (name === "manifest.csv") {
        manifest = readManifest(read(["propertyName", "value"], false), issue);
      } else if (!filenames.has(name)) {
        issue("unknown_file", "Unknown OneRoster filename.");
      } else if (!supported(name)) {
        issue("unsupported_file", "No schema registered for this file.");
      } else {
        const csv = read(Object.keys(schemas[name].shape));
        const parsed = records.read(
          name,
          csv.map(({ record, values }) => ({
            record,
            values: decodeRow(name, values)
          }))
        );
        Object.assign(files, { [name]: parsed });
      }
    }
    if (!manifest) report.file("manifest.csv")("missing_file", "The manifest is required.");
    checkInventory(names, manifest, required, report);
    records.resolve(receiver);
    if (manifest) {
      for (const [name, file] of Object.entries(files)) {
        const hint = manifest[`file.${name.slice(0, -4) as Kind}`];
        if (
          hint &&
          hint !== "absent" &&
          hint !== file.mode &&
          !report.diagnostics.some((d) => d.file === name && d.severity === "error")
        ) {
          report.file(name)(
            "mode_mismatch",
            "Using row mode instead of manifest hint.",
            2,
            "status",
            "warning"
          );
        }
      }
    }
    return report.result({ manifest: manifest!, files, ...(preview && { csv: preview }) });
  }

  function author(input: AuthoredFileSet): CsvResult<ParsedFileSet> {
    const report = new Report(referenceCheck);
    const files: ParsedFileSet["files"] = {};
    const records = new Records(report);
    for (const [name, file] of Object.entries(input.files)) {
      const issue = report.file(name);
      if (!supported(name)) {
        issue("unknown_file", "No schema registered for this file.");
        continue;
      }
      if (!file?.rows?.length) {
        issue("empty_file", "A supplied CSV requires at least one data row.");
        continue;
      }
      const parsed = records.read(
        name,
        file.rows.map((values, index) => ({ record: index + 2, values }))
      );
      if (parsed.mode !== file.mode)
        issue("invalid_mode", "Authored mode must match the records.", 2, "status");
      Object.assign(files, { [name]: parsed });
    }
    records.resolve(receiver);
    checkInventory(new Set(Object.keys(files)), undefined, required, report);
    const manifest = makeManifest(files, report.file("manifest.csv"), input.manifest);
    return report.result({ manifest, files });
  }

  function write(input: AuthoredFileSet): CsvResult<WrittenCsv[]>;
  function write(input: AuthoredFileSet, format: "zip"): CsvResult<Uint8Array>;
  function write(input: AuthoredFileSet, format?: "zip"): CsvResult<WrittenCsv[] | Uint8Array> {
    const result = author(input);
    if (!result.valid) return result;
    const { manifest, files } = result.data;
    const properties = Object.entries(manifest).map(([propertyName, value]) => ({ propertyName, value }));
    const data = [{ name: "manifest.csv", content: stringifyCsv(["propertyName", "value"], properties) }];
    for (const [name, file] of Object.entries(files)) {
      const headers = new Set(Object.keys(schemas[name as SupportedFile].shape));
      for (const row of file.rows) {
        for (const key of Object.keys(row)) if (metadataKey.test(key)) headers.add(key);
      }
      data.push({
        name,
        content: stringifyCsv(
          [...headers],
          file.rows.map((row) => encodeRow(name as SupportedFile, row))
        )
      });
    }
    if (format === "zip") {
      const files = Object.fromEntries(data.map(({ name, content }) => [name, strToU8(content)]));
      return { ...result, data: zipSync(files) };
    }
    return { ...result, data };
  }

  function verdict({ valid, diagnostics, referenceCheck }: CsvValidation): CsvValidation {
    return { valid, diagnostics, referenceCheck };
  }

  function validate(input: ZipUpload): Promise<CsvValidation>;
  function validate(input: CsvInput | string | AuthoredFileSet): CsvValidation;
  function validate(input: ZipUpload | CsvInput | string | AuthoredFileSet) {
    if (typeof input === "string") return verdict(parse(input));
    if ("arrayBuffer" in input) return parse(input).then(verdict);
    return verdict("files" in input ? author(input) : parse(input));
  }

  return { parse, validate, write };
}
