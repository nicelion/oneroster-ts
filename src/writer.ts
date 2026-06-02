import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import AdmZip from "adm-zip";
import { csvFileSpecs, dataFileSpecs } from "./files.js";
import { createManifest } from "./manifest.js";
import type { OneRosterDataset } from "./schemas.js";
import { stringifyCsv } from "./csv.js";

export interface WriteOneRosterZipOptions {
  /** Optional system name written when a manifest needs to be created. */
  systemName?: string;
  /** Optional system code written when a manifest needs to be created. */
  systemCode?: string;
}

/**
 * Write a OneRoster dataset to a ZIP file on disk.
 *
 * Empty data files are omitted from the ZIP and should be marked `absent` in
 * manifest.csv. If the dataset has no manifest rows, one is created.
 *
 * @param dataset Parsed or generated OneRoster dataset.
 * @param outputPath Destination ZIP path.
 * @param options Manifest defaults used only when the manifest must be created.
 */
export async function writeOneRosterZip(
  dataset: OneRosterDataset,
  outputPath: string,
  options: WriteOneRosterZipOptions = {}
): Promise<void> {
  const zip = createOneRosterZip(dataset, options);
  await mkdir(path.dirname(path.resolve(outputPath)), { recursive: true });
  await writeFile(outputPath, zip.toBuffer());
}

/**
 * Create an in-memory OneRoster ZIP from a dataset.
 *
 * @param dataset Parsed or generated OneRoster dataset.
 * @param options Manifest defaults used only when the manifest must be created.
 * @returns AdmZip instance containing the CSV package.
 */
export function createOneRosterZip(
  dataset: OneRosterDataset,
  options: WriteOneRosterZipOptions = {}
): AdmZip {
  const zip = new AdmZip();
  const datasetWithManifest = {
    ...dataset,
    manifest:
      dataset.manifest.length > 0
        ? dataset.manifest
        : createManifest(dataset, {
            systemName: options.systemName,
            systemCode: options.systemCode
          })
  };

  // Write files in the supported spec order for predictable ZIP contents.
  for (const spec of csvFileSpecs) {
    const rows = datasetWithManifest[spec.datasetKey] as Record<string, unknown>[];
    zip.addFile(spec.fileName, Buffer.from(stringifyCsv(spec.headers, rows), "utf8"));
  }

  // Partial exports should not contain empty CSV files for absent datasets.
  for (const spec of dataFileSpecs) {
    const rows = datasetWithManifest[spec.datasetKey] as Record<string, unknown>[];
    if (rows.length === 0) {
      zip.deleteFile(spec.fileName);
    }
  }

  return zip;
}
