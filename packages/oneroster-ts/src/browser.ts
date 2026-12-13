export * from "./types.js";
export * from "./schemas.js";
export * from "./files.js";
export * from "./csv.js";
export * from "./manifest.js";
export * from "./validation.js";
export * from "./generator.js";
export * from "./browser-parser.js";
export type * from "./binding/index.js";
import { configure, type BindingOptions, type CsvBinding } from "./binding/index.js";

/** Configure OneRoster 1.2 operations and optional required filenames. Unsupported versions throw a RangeError. */
export function createOneRoster(config: BindingOptions): CsvBinding {
  return configure(config);
}
