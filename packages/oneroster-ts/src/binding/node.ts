import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { configure, type BindingOptions, type CsvBinding, type CsvInput, type NamedCsv } from "./index.js";
import { filenames } from "./manifest.js";

function readDirectory(path: string, prefix = ""): NamedCsv[] {
  const entries: NamedCsv[] = [];
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const target = join(path, entry.name);
    const name = prefix + entry.name;
    if (entry.isDirectory()) {
      entries.push(...readDirectory(target, name + "/"));
    } else {
      if (!entry.isFile()) throw new Error("Expected a regular file.");
      const known = name === "manifest.csv" || filenames.has(name);
      entries.push({ name, content: known ? readFileSync(target) : "" });
    }
  }
  return entries;
}

function readPath(path: string): CsvInput {
  return statSync(path).isDirectory() ? readDirectory(path) : readFileSync(path);
}

/** Configure OneRoster 1.2 operations with optional required filenames and Node path support. Unsupported versions throw a RangeError. */
export function createOneRoster(config: BindingOptions): CsvBinding<string> {
  return configure(config, readPath);
}
