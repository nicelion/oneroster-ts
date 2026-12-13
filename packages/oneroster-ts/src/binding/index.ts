import { decodeRow, encodeRow } from "./codec.js";
import { stringifyCsv } from "../csv.js";
import { Records, indexSnapshot, type ReceiverSnapshot } from "./records.js";
import { readCsv, metadataKey } from "./csv.js";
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

export interface BindingOptions {
  version: "1.2";
  /** Index known records at configuration time to check external Delta references. */
  receiverSnapshot?: ReceiverSnapshot;
  requiredFiles?: readonly DataFilename[];
}

export interface CsvBinding {
  /** Read named UTF-8 CSVs. Returns the typed file set and warnings on success, or diagnostics alone on failure. */
  parse(input: readonly NamedCsv[]): CsvResult<ParsedFileSet>;
  /** Check an upload or authored file set. Returns validity and diagnostics, including any warnings. */
  validate(input: readonly NamedCsv[] | AuthoredFileSet): CsvValidation;
  /** Validate authored or parsed records and emit named CSVs with a derived manifest. Errors prevent all output. */
  write(input: AuthoredFileSet): CsvResult<{ name: string; content: string }[]>;
}

function supported(name: string): name is SupportedFile {
  return Object.hasOwn(schemas, name);
}

/** Configure OneRoster 1.2 operations and optional required filenames. Unsupported versions throw a RangeError. */
export function createOneRoster(config: BindingOptions): CsvBinding {
  if (config.version !== "1.2") throw new RangeError("Expected OneRoster version 1.2.");
  const receiver = config.receiverSnapshot && indexSnapshot(config.receiverSnapshot);
  const required = config.requiredFiles ?? [];

  function parse(input: readonly NamedCsv[]): CsvResult<ParsedFileSet> {
    const report = new Report(receiver ? "receiver" : "standalone");
    const files: ParsedFileSet["files"] = {};
    const records = new Records(report);
    const names = new Set<string>();
    let manifest;
    for (const { name, content } of input) {
      const issue = report.file(name);
      if (names.has(name)) {
        issue("duplicate_file", "Duplicate filename.");
        continue;
      }
      names.add(name);
      if (/[/\\]/.test(name)) {
        issue("nested_file", "Files must be at the root.");
      } else if (name === "manifest.csv") {
        manifest = readManifest(readCsv(content, ["propertyName", "value"], issue, false), issue);
      } else if (!filenames.has(name)) {
        issue("unknown_file", "Unknown OneRoster filename.");
      } else if (!supported(name)) {
        issue("unsupported_file", "No schema registered for this file.");
      } else {
        const csv = readCsv(content, Object.keys(schemas[name].shape), issue);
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
    return report.result({ manifest: manifest!, files });
  }

  function author(input: AuthoredFileSet): CsvResult<ParsedFileSet> {
    const report = new Report(receiver ? "receiver" : "standalone");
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

  return {
    parse,
    validate(input) {
      const { valid, diagnostics, referenceCheck } = "files" in input ? author(input) : parse(input);
      return { valid, diagnostics, referenceCheck };
    },
    write(input) {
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
      return { ...result, data };
    }
  };
}
