import { parseCsv } from "./csv.js";
import { csvFileSpecs, dataFileSpecs, supportedFileNames } from "./files.js";
import type { ManifestPropertyName, OneRosterDataset } from "./schemas.js";
import type { OneRosterParseResult, ValidationError } from "./types.js";
import { validateOneRosterDataset, type ValidationOptions } from "./validation.js";

export function parseFileMap(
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
    dataset[spec.datasetKey] = parsed.rows.map((row) =>
      spec.schema.safeParse(row).success ? spec.schema.parse(row) : row
    ) as never;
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

  return errors.length === 0 ? { valid: true, errors: [], dataset } : { valid: false, errors };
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
