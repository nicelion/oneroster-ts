import AdmZip from "adm-zip";
import { parseCsv, stringifyCsv, type ParsedCsv } from "./csv.js";
import {
  dataFileSpecs,
  manifestSpec,
  type DatasetKey,
  type OneRosterFileName
} from "./files.js";
import { createManifest, type ManifestOptions } from "./manifest.js";
import type { ZipInput } from "./parser.js";
import { userRoleSchema, type OneRosterDataset } from "./schemas.js";
import type { ValidationError } from "./types.js";
import { validateOneRosterDataset } from "./validation.js";

// OneRoster CSV binding 1.2.1, Table 3.1. This path keeps the legacy wire format intact.
const manifestFiles = [
  "academicSessions",
  "categories",
  "classes",
  "classResources",
  "courses",
  "courseResources",
  "demographics",
  "enrollments",
  "lineItemLearningObjectiveIds",
  "lineItems",
  "lineItemScoreScales",
  "orgs",
  "resources",
  "resultLearningObjectiveIds",
  "results",
  "resultScoreScales",
  "roles",
  "scoreScales",
  "userProfiles",
  "userResources",
  "users"
] as const;

const bulkSpecs = dataFileSpecs.map((spec) => ({
  ...spec,
  headers:
    spec.datasetKey === "users"
      ? [
          ...spec.headers.filter(
            (name) => name !== "role" && name !== "orgSourcedIds"
          ),
          "userMasterIdentifier",
          "preferredGivenName",
          "preferredMiddleName",
          "preferredFamilyName",
          "primaryOrgSourcedId",
          "pronouns"
        ]
      : spec.headers.map((name) =>
          name === "userProfile" ? "userProfileSourcedId" : name
        )
}));

/** Write the seven supported rostering files using the OneRoster 1.2 bulk CSV binding. */
export function createOneRoster12BulkZip(
  dataset: OneRosterDataset,
  options: ManifestOptions = {}
): AdmZip {
  const zip = new AdmZip();
  const present = new Set<string>();
  for (const spec of bulkSpecs) {
    const rows = dataset[spec.datasetKey];
    if (rows.length === 0) continue;
    const csvRows =
      spec.datasetKey === "users"
        ? dataset.users.map((user) => ({
            ...user,
            primaryOrgSourcedId: user.orgSourcedIds[0]
          }))
        : spec.datasetKey === "roles"
          ? dataset.roles.map((role) => ({
              ...role,
              userProfileSourcedId: role.userProfile
            }))
          : rows;
    zip.addFile(
      spec.fileName,
      Buffer.from(stringifyCsv(spec.headers, csvRows), "utf8")
    );
    present.add(spec.datasetKey);
  }

  const manifest = [
    { propertyName: "manifest.version", value: "1.0" },
    { propertyName: "oneroster.version", value: "1.2" },
    ...manifestFiles.map((name) => ({
      propertyName: `file.${name}`,
      value: present.has(name) ? "bulk" : "absent"
    })),
    {
      propertyName: "source.systemName",
      value: options.systemName ?? "oneroster-ts"
    },
    {
      propertyName: "source.systemCode",
      value: options.systemCode ?? "oneroster-ts"
    }
  ];
  zip.addFile(
    manifestSpec.fileName,
    Buffer.from(stringifyCsv(manifestSpec.headers, manifest), "utf8")
  );
  return zip;
}

type BulkFile = Pick<ParsedCsv, "headers" | "rows"> & {
  name: OneRosterFileName;
};
type BulkParseResult =
  | { valid: true; files: BulkFile[]; dataset: OneRosterDataset }
  | { valid: false; errors: ValidationError[] };

/** Parse and validate a 1.2 bulk ZIP containing the supported rostering files. */
export function parseOneRoster12BulkZip(input: ZipInput): BulkParseResult {
  const zip =
    typeof input === "string"
      ? new AdmZip(input)
      : new AdmZip(Buffer.from(input));
  const specs = [manifestSpec, ...bulkSpecs];
  const parsed = new Map<OneRosterFileName, BulkFile>();
  const errors: ValidationError[] = [];
  for (const entry of zip.getEntries()) {
    const spec = specs.find(
      (candidate) => candidate.fileName === entry.entryName
    );
    if (!spec || parsed.has(spec.fileName)) {
      errors.push({
        file: entry.entryName,
        code: "unexpected_file",
        message: "Expected a unique roster CSV at the ZIP root"
      });
      continue;
    }
    const {
      headers,
      rows,
      errors: csvErrors
    } = parseCsv(
      entry
        .getData()
        .toString("utf8")
        .replace(/^\uFEFF/, ""),
      spec.fileName,
      spec.headers
    );
    errors.push(...csvErrors);
    if (
      !rows.length ||
      rows.some((row) =>
        Object.values(row).some((value) => value.includes("\r"))
      )
    ) {
      errors.push({
        file: spec.fileName,
        code: "invalid_csv",
        message: "CSV must contain data rows without embedded carriage returns"
      });
    }
    parsed.set(spec.fileName, { name: spec.fileName, headers, rows });
  }

  const manifestRows = parsed.get("manifest.csv")?.rows ?? [];
  const manifest = new Map(
    manifestRows.map(({ propertyName, value }) => [propertyName, value])
  );
  if (
    manifest.size !== manifestRows.length ||
    manifest.get("manifest.version") !== "1.0" ||
    manifest.get("oneroster.version") !== "1.2"
  ) {
    errors.push({
      file: "manifest.csv",
      code: "invalid_manifest",
      message: "Expected unique OneRoster 1.2 manifest properties"
    });
  }
  for (const name of manifestFiles) {
    const expected = parsed.has(`${name}.csv` as OneRosterFileName)
      ? "bulk"
      : "absent";
    if (manifest.get(`file.${name}`) !== expected) {
      errors.push({
        file: "manifest.csv",
        field: `file.${name}`,
        code: "invalid_manifest_value",
        message: `Expected ${expected}`
      });
    }
  }
  if (errors.length) return { valid: false, errors };

  // Rebuild the internal user representation from 1.2 role assignments for shared validation.
  const rolesByUser = new Map<string, Record<string, string>[]>();
  for (const role of parsed.get("roles.csv")?.rows ?? []) {
    const userId = role.userSourcedId ?? "";
    const roles = rolesByUser.get(userId) ?? [];
    roles.push(role);
    rolesByUser.set(userId, roles);
  }
  const records = Object.fromEntries(
    bulkSpecs.map((spec) => {
      const rows = (parsed.get(spec.fileName)?.rows ?? []).map((row, index) => {
        let input: Record<string, unknown> = row;
        if (spec.datasetKey === "users") {
          const roles = rolesByUser.get(row.sourcedId ?? "") ?? [];
          const orgIds = [...new Set(roles.map((role) => role.orgSourcedId))];
          if (
            row.primaryOrgSourcedId &&
            !orgIds.includes(row.primaryOrgSourcedId)
          ) {
            orgIds.unshift(row.primaryOrgSourcedId);
          }
          const role = userRoleSchema.safeParse(roles[0]?.role);
          input = {
            ...row,
            orgSourcedIds: roles.length ? orgIds : [],
            role: role.success ? role.data : "administrator"
          };
        } else if (spec.datasetKey === "roles") {
          if (row.userProfileSourcedId) {
            errors.push({
              file: spec.fileName,
              row: index + 2,
              field: "userProfileSourcedId",
              code: "missing_reference",
              message:
                "User profiles are outside the supported rostering file set"
            });
          }
          input = { ...row, userProfile: row.userProfileSourcedId };
        }
        const result = spec.schema.safeParse(input);
        if (result.success) return result.data;
        for (const issue of result.error.issues) {
          errors.push({
            file: spec.fileName,
            row: index + 2,
            field: issue.path.join("."),
            code: "schema",
            message: issue.message
          });
        }
      });
      return [spec.datasetKey, rows];
    })
  ) as Pick<OneRosterDataset, DatasetKey>;
  if (errors.length) return { valid: false, errors };

  const dataset = {
    ...records,
    manifest: createManifest(records, {
      systemName: manifest.get("source.systemName"),
      systemCode: manifest.get("source.systemCode")
    })
  };
  const validation = validateOneRosterDataset(dataset, {
    mode: "bulk",
    allowExternalReferences: false
  });
  if (!validation.valid) return { valid: false, errors: validation.errors };
  const files = specs.flatMap(({ fileName }) => {
    const file = parsed.get(fileName);
    return file ? [file] : [];
  });
  return { valid: true, files, dataset };
}
