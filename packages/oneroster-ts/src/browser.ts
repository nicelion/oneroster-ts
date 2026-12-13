export * from "./public.js";
import { configure, type BindingOptions, type CsvBinding } from "./binding/index.js";

/** Configure OneRoster 1.2 operations and optional required filenames. Unsupported versions throw a RangeError. */
export function createOneRoster(config: BindingOptions): CsvBinding {
  return configure(config);
}
