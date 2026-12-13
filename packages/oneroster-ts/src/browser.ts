export * from "./public.js";
import { configure, type BindingOptions, type CsvBinding } from "./binding/index.js";

/**
 * Configure OneRoster 1.2 parsing, validation, and writing in a browser.
 *
 * Use bytes or named CSVs for synchronous calls. Await a File or Blob upload.
 * Filesystem paths are available only in Node.js.
 *
 * @param config - Exchange version, required files, and optional receiver snapshot.
 * @returns A reusable binding that validates every supplied file, including optional ones.
 * @throws RangeError if the requested version is unsupported.
 * @example
 * ```ts
 * import { createOneRoster } from "@nicelion/oneroster-ts";
 *
 * async function inspectUpload(file: File) {
 *   const api = createOneRoster({ version: "1.2" });
 *   return api.parse(file, { includeCsv: true });
 * }
 * ```
 */
export function createOneRoster(config: BindingOptions): CsvBinding {
  return configure(config);
}
