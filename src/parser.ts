import { Readable } from "node:stream";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import AdmZip from "adm-zip";
import { parseCsv } from "./csv.js";
import { csvFileSpecByName, csvFileSpecs, dataFileSpecs, supportedFileNames } from "./files.js";
import type { ManifestPropertyName, OneRosterDataset } from "./schemas.js";
import type { OneRosterParseResult, ValidationError } from "./types.js";
import { validateOneRosterDataset, type ValidationOptions } from "./validation.js";

/** Input accepted by parseOneRosterZip: a path or ZIP bytes. */
export type ZipInput = string | Buffer | Uint8Array;

interface BlobLike {
  arrayBuffer(): Promise<ArrayBuffer>;
}

interface SdkStreamLike {
  transformToByteArray(): Promise<Uint8Array>;
}

interface WebReadableStreamLike {
  getReader(): {
    read(): Promise<{ done: boolean; value?: Uint8Array }>;
    releaseLock?: () => void;
  };
}

/**
 * Flexible input accepted by parseOneRosterCsv.
 *
 * This covers local paths, ZIP bytes, Node streams, web streams, Blob-like
 * values, AWS SDK stream bodies, and objects shaped like S3 GetObject results.
 */
export type OneRosterCsvInput =
  | string
  | Buffer
  | Uint8Array
  | ArrayBuffer
  | BlobLike
  | SdkStreamLike
  | Readable
  | AsyncIterable<Uint8Array>
  | WebReadableStreamLike
  | { Body: OneRosterCsvInput };

/**
 * Parse and validate a OneRoster CSV package from the most common input shapes.
 *
 * String inputs are treated as filesystem paths and may point to either a ZIP
 * file or an extracted CSV directory. Byte and stream inputs are treated as ZIP
 * contents, which is the shape commonly returned from object storage downloads.
 *
 * @param input Local path, ZIP bytes, stream/body object, or S3-style { Body } object.
 * @param options Validation options.
 */
export async function parseOneRosterCsv(
  input: OneRosterCsvInput,
  options: ValidationOptions = {}
): Promise<OneRosterParseResult<OneRosterDataset>> {
  if (typeof input === "string") {
    const pathStat = await stat(input);
    return pathStat.isDirectory()
      ? parseOneRosterDirectory(input, options)
      : parseOneRosterZip(input, options);
  }

  const bytes = await inputToBuffer(input);
  return parseOneRosterZip(bytes, options);
}

/**
 * Parse and validate a OneRoster ZIP file.
 *
 * ZIP entries must be CSV files at the ZIP root. The result always includes the
 * parsed dataset plus any parse, manifest, schema, or relationship errors.
 *
 * @param input Path to a ZIP file, Buffer, or Uint8Array.
 * @param options Validation options.
 */
export async function parseOneRosterZip(
  input: ZipInput,
  options: ValidationOptions = {}
): Promise<OneRosterParseResult<OneRosterDataset>> {
  const zip = typeof input === "string" ? new AdmZip(input) : new AdmZip(Buffer.from(input));
  const files = new Map<string, string>();
  const errors: ValidationError[] = [];

  // OneRoster CSV packages place files at the ZIP root, not inside folders.
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) {
      continue;
    }
    const fileName = path.basename(entry.entryName);
    if (entry.entryName.includes("/") && path.dirname(entry.entryName) !== ".") {
      errors.push({
        file: entry.entryName,
        code: "nested_zip_entry",
        message: "OneRoster CSV files must be at the ZIP root"
      });
      continue;
    }
    files.set(fileName, entry.getData().toString("utf8"));
  }

  return parseFileMap(files, errors, options);
}

/**
 * Parse and validate an extracted OneRoster CSV directory.
 *
 * Only top-level `.csv` files are read. Non-CSV files and subdirectories are ignored.
 *
 * @param directoryPath Directory containing extracted OneRoster CSV files.
 * @param options Validation options.
 */
export async function parseOneRosterDirectory(
  directoryPath: string,
  options: ValidationOptions = {}
): Promise<OneRosterParseResult<OneRosterDataset>> {
  const files = new Map<string, string>();
  const errors: ValidationError[] = [];
  const entries = await readdir(directoryPath, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    if (entry.name.endsWith(".csv")) {
      files.set(entry.name, await readFile(path.join(directoryPath, entry.name), "utf8"));
    }
  }

  return parseFileMap(files, errors, options);
}

async function inputToBuffer(input: Exclude<OneRosterCsvInput, string>): Promise<Buffer> {
  if (Buffer.isBuffer(input)) {
    return input;
  }
  if (input instanceof Uint8Array) {
    return Buffer.from(input);
  }
  if (input instanceof ArrayBuffer) {
    return Buffer.from(input);
  }
  if (isBodyWrapper(input)) {
    return inputToBuffer(input.Body as Exclude<OneRosterCsvInput, string>);
  }
  if (isSdkStreamLike(input)) {
    return Buffer.from(await input.transformToByteArray());
  }
  if (isBlobLike(input)) {
    return Buffer.from(await input.arrayBuffer());
  }
  if (isWebReadableStreamLike(input)) {
    return readWebStream(input);
  }
  if (isAsyncIterable(input)) {
    return readAsyncIterable(input);
  }

  throw new TypeError("Unsupported OneRoster CSV input type");
}

function isBodyWrapper(input: unknown): input is { Body: OneRosterCsvInput } {
  return typeof input === "object" && input !== null && "Body" in input;
}

function isSdkStreamLike(input: unknown): input is SdkStreamLike {
  return (
    typeof input === "object" &&
    input !== null &&
    "transformToByteArray" in input &&
    typeof input.transformToByteArray === "function"
  );
}

function isBlobLike(input: unknown): input is BlobLike {
  return (
    typeof input === "object" &&
    input !== null &&
    "arrayBuffer" in input &&
    typeof input.arrayBuffer === "function"
  );
}

function isWebReadableStreamLike(input: unknown): input is WebReadableStreamLike {
  return (
    typeof input === "object" &&
    input !== null &&
    "getReader" in input &&
    typeof input.getReader === "function"
  );
}

function isAsyncIterable(input: unknown): input is AsyncIterable<Uint8Array> {
  return (
    typeof input === "object" &&
    input !== null &&
    Symbol.asyncIterator in input
  );
}

async function readAsyncIterable(input: AsyncIterable<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of input) {
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function readWebStream(input: WebReadableStreamLike): Promise<Buffer> {
  const reader = input.getReader();
  const chunks: Buffer[] = [];
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) {
        break;
      }
      if (result.value) {
        chunks.push(Buffer.from(result.value));
      }
    }
  } finally {
    reader.releaseLock?.();
  }
  return Buffer.concat(chunks);
}

function parseFileMap(
  files: Map<string, string>,
  parseErrors: ValidationError[],
  options: ValidationOptions
): OneRosterParseResult<OneRosterDataset> {
  const dataset = emptyDataset();
  const errors = [...parseErrors];

  // Unexpected CSVs usually mean the manifest or supported file set does not match.
  for (const fileName of files.keys()) {
    if (fileName.endsWith(".csv") && !supportedFileNames.includes(fileName as never)) {
      errors.push({
        file: fileName,
        code: "unexpected_file",
        message: `${fileName} is not part of the supported OneRoster v1 rostering set`
      });
    }
  }

  // Parse each known CSV using the spec header order from files.ts.
  for (const spec of csvFileSpecs) {
    const text = files.get(spec.fileName);
    if (!text) {
      if (spec.fileName === "manifest.csv") {
        errors.push({
          file: spec.fileName,
          code: "missing_file",
          message: "manifest.csv is required"
        });
      }
      continue;
    }

    const parsed = parseCsv(text, spec.fileName, spec.headers);
    errors.push(...parsed.errors);
    dataset[spec.datasetKey] = parsed.rows.map((row) => spec.schema.safeParse(row).success
      ? spec.schema.parse(row)
      : row) as never;
  }

  // Validate manifest file-presence claims before deeper schema/reference checks.
  const manifestProperties = new Map(dataset.manifest.map((row) => [row.propertyName, row.value]));
  for (const spec of dataFileSpecs) {
    const property = `file.${spec.datasetKey}` as ManifestPropertyName;
    const manifestValue = manifestProperties.get(property);
    const filePresent = files.has(spec.fileName);
    if ((manifestValue === "bulk" || manifestValue === "delta") && !filePresent) {
      errors.push({
        file: "manifest.csv",
        field: property,
        code: "manifest_file_missing",
        message: `${spec.fileName} is listed in manifest but missing from input`
      });
    }
    if (manifestValue === "absent" && filePresent) {
      errors.push({
        file: "manifest.csv",
        field: property,
        code: "manifest_unexpected_file",
        message: `${spec.fileName} is present but manifest marks it absent`
      });
    }
  }

  const validation = validateOneRosterDataset(dataset, options);
  errors.push(...validation.errors);

  return { dataset, valid: errors.length === 0, errors };
}

function emptyDataset(): OneRosterDataset {
  return {
    manifest: [],
    academicSessions: [],
    orgs: [],
    courses: [],
    classes: [],
    users: [],
    roles: [],
    enrollments: []
  };
}
