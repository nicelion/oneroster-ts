import { allOneRosterManifestProperties, dataFileSpecs } from "./files.js";
import type { ManifestRow, OneRosterDataset } from "./schemas.js";

export interface ManifestOptions {
  /** Value for source.systemName. Defaults to oneroster-ts. */
  systemName?: string;
  /** Value for source.systemCode. Defaults to oneroster-ts. */
  systemCode?: string;
}

/**
 * Create a OneRoster manifest from the rows currently present in a dataset.
 *
 * Supported data files with rows are marked `bulk`; files without rows are
 * marked `absent`. Callers can convert `bulk` to `delta` for delta packages.
 *
 * @param dataset Dataset or partial dataset to describe.
 * @param options Optional source metadata.
 */
export function createManifest(dataset: Partial<OneRosterDataset>, options: ManifestOptions = {}): ManifestRow[] {
  const values = new Map<string, string>();

  values.set("manifest.version", "1.0");
  values.set("oneroster.version", "1.2");
  values.set("source.systemName", options.systemName ?? "oneroster-ts");
  values.set("source.systemCode", options.systemCode ?? "oneroster-ts");

  for (const spec of dataFileSpecs) {
    const rows = dataset[spec.datasetKey] as unknown[] | undefined;
    values.set(`file.${spec.datasetKey}`, rows && rows.length > 0 ? "bulk" : "absent");
  }

  return allOneRosterManifestProperties.map((propertyName) => ({
    propertyName,
    value: values.get(propertyName) ?? "absent"
  }));
}

/**
 * Read a manifest property value by name.
 *
 * @param manifest Parsed manifest rows.
 * @param propertyName Manifest property to look up.
 */
export function manifestValue(manifest: readonly ManifestRow[], propertyName: string): string | undefined {
  return manifest.find((row) => row.propertyName === propertyName)?.value;
}
