import { unzipSync } from "fflate";
import { parseFileMap } from "./parser-core.js";
import type { OneRosterDataset } from "./schemas.js";
import type { OneRosterParseResult, ValidationError } from "./types.js";
import type { ValidationOptions } from "./validation.js";

interface BlobLike {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type BrowserOneRosterCsvInput = BlobLike | ArrayBuffer | Uint8Array;

/**
 * Parse and validate a OneRoster ZIP file in browser-compatible runtimes.
 *
 * File and Blob inputs are read with arrayBuffer(), then decompressed in memory.
 * This entry point is intended for browser uploads/downloads, such as a
 * SvelteKit client component receiving a File or Supabase Storage Blob.
 */
export async function parseOneRosterCsv(
  input: BrowserOneRosterCsvInput,
  options: ValidationOptions = {}
): Promise<OneRosterParseResult<OneRosterDataset>> {
  return parseOneRosterZip(input, options);
}

/**
 * Parse and validate browser ZIP bytes containing OneRoster CSV files.
 *
 * The ZIP must contain OneRoster CSV files at the root.
 */
export async function parseOneRosterZip(
  input: BrowserOneRosterCsvInput,
  options: ValidationOptions = {}
): Promise<OneRosterParseResult<OneRosterDataset>> {
  const bytes = await inputToBytes(input);
  const entries = unzipSync(bytes);
  const files = new Map<string, string>();
  const errors: ValidationError[] = [];
  const decoder = new TextDecoder();

  for (const [entryName, contents] of Object.entries(entries)) {
    if (entryName.endsWith("/")) {
      continue;
    }
    const fileName = basename(entryName);
    if (entryName.includes("/")) {
      errors.push({
        file: entryName,
        code: "nested_zip_entry",
        message: "OneRoster CSV files must be at the ZIP root"
      });
      continue;
    }
    files.set(fileName, decoder.decode(contents));
  }

  return parseFileMap(files, errors, options);
}

async function inputToBytes(input: BrowserOneRosterCsvInput): Promise<Uint8Array> {
  if (input instanceof Uint8Array) {
    return input;
  }
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  return new Uint8Array(await input.arrayBuffer());
}

function basename(value: string): string {
  return value.split("/").at(-1) ?? value;
}
