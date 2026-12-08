import { dataFileSpecs } from "./files.js";
import type {
  AcademicSessionRow,
  ClassRow,
  CourseRow,
  EnrollmentRow,
  OneRosterDataset,
  OrgRow,
  RoleRow,
  UserRow
} from "./schemas.js";
import { manifestValue } from "./manifest.js";
import type { OneRosterMode, ValidationError, ValidationResult } from "./types.js";

export interface ValidationOptions {
  /** Force validation as bulk or delta. Defaults to the mode inferred from manifest.csv. */
  mode?: OneRosterMode;
  /**
   * Allow references to IDs that are not included in this dataset.
   *
   * Defaults to true for delta or partial-file datasets, because those packages
   * often reference records already present in the receiving system.
   */
  allowExternalReferences?: boolean;
}

/**
 * Validate a parsed or generated OneRoster dataset.
 *
 * Checks row schemas, bulk/delta status fields, manifest consistency, duplicate
 * sourcedIds, and cross-file references. Partial delta-style packages allow
 * references to records outside the payload unless allowExternalReferences is false.
 *
 * @param dataset OneRoster dataset to validate.
 * @param options Validation behavior overrides.
 */
export function validateOneRosterDataset(
  dataset: OneRosterDataset,
  options: ValidationOptions = {}
): ValidationResult {
  const mode = options.mode ?? inferMode(dataset);
  const allowExternalReferences =
    options.allowExternalReferences ?? (mode === "delta" || isPartialDataset(dataset));
  const errors: ValidationError[] = [];

  // Run row-level Zod schema validation before relationship validation.
  for (const spec of dataFileSpecs) {
    const rows = dataset[spec.datasetKey] as Record<string, unknown>[];
    for (const [index, row] of rows.entries()) {
      const result = spec.schema.safeParse(row);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({
            file: spec.fileName,
            row: index + 2,
            field: issue.path.join(".") || undefined,
            code: "schema",
            message: issue.message
          });
        }
      }
      validateModeFields(spec.fileName, index + 2, row, mode, errors);
    }
  }

  validateManifest(dataset, errors);
  validateReferences(dataset, errors, { allowExternalReferences });

  return errors.length === 0 ? { valid: true, errors: [] } : { valid: false, errors };
}

function isPartialDataset(dataset: OneRosterDataset): boolean {
  return dataFileSpecs.some((spec) => manifestValue(dataset.manifest, `file.${spec.datasetKey}`) === "absent");
}

function inferMode(dataset: OneRosterDataset): OneRosterMode {
  // A single delta-marked file makes the package delta for status-field purposes.
  for (const spec of dataFileSpecs) {
    const value = manifestValue(dataset.manifest, `file.${spec.datasetKey}`);
    if (value === "delta") {
      return "delta";
    }
  }
  return "bulk";
}

function validateModeFields(
  file: string,
  row: number,
  rowData: Record<string, unknown>,
  mode: OneRosterMode,
  errors: ValidationError[]
) {
  if (mode === "bulk") {
    if (rowData.status !== "" || rowData.dateLastModified !== "") {
      errors.push({
        file,
        row,
        code: "bulk_status_fields",
        message: "Bulk exports must leave status and dateLastModified blank"
      });
    }
    return;
  }

  if (rowData.status === "" || rowData.dateLastModified === "") {
    errors.push({
      file,
      row,
      code: "delta_status_fields",
      message: "Delta exports must include status and dateLastModified"
    });
  }
}

function validateManifest(dataset: OneRosterDataset, errors: ValidationError[]) {
  const seen = new Set<string>();
  for (const [index, row] of dataset.manifest.entries()) {
    if (seen.has(row.propertyName)) {
      errors.push({
        file: "manifest.csv",
        row: index + 2,
        field: "propertyName",
        code: "duplicate_manifest_property",
        message: `Duplicate manifest property ${row.propertyName}`
      });
    }
    seen.add(row.propertyName);
  }

  // Manifest claims must match the in-memory dataset, including selected-file exports.
  for (const spec of dataFileSpecs) {
    const value = manifestValue(dataset.manifest, `file.${spec.datasetKey}`);
    const rowCount = (dataset[spec.datasetKey] as unknown[]).length;
    if (!value) {
      errors.push({
        file: "manifest.csv",
        field: `file.${spec.datasetKey}`,
        code: "missing_manifest_property",
        message: `Missing manifest property file.${spec.datasetKey}`
      });
    } else if (value === "absent" && rowCount > 0) {
      errors.push({
        file: "manifest.csv",
        field: `file.${spec.datasetKey}`,
        code: "manifest_absent_with_rows",
        message: `${spec.fileName} has rows but manifest marks it absent`
      });
    } else if ((value === "bulk" || value === "delta") && rowCount === 0) {
      errors.push({
        file: "manifest.csv",
        field: `file.${spec.datasetKey}`,
        code: "manifest_present_without_rows",
        message: `${spec.fileName} is marked ${value} but has no rows`
      });
    } else if (!["absent", "bulk", "delta"].includes(value)) {
      errors.push({
        file: "manifest.csv",
        field: `file.${spec.datasetKey}`,
        code: "invalid_manifest_value",
        message: `Unsupported manifest value ${value}`
      });
    }
  }
}

function validateReferences(
  dataset: OneRosterDataset,
  errors: ValidationError[],
  options: { allowExternalReferences: boolean }
) {
  const orgIds = idSet(dataset.orgs);
  const courseIds = idSet(dataset.courses);
  const classIds = idSet(dataset.classes);
  const userIds = idSet(dataset.users);
  const sessionIds = idSet(dataset.academicSessions);
  const schoolIds = new Set(dataset.orgs.filter((org) => org.type === "school").map((org) => org.sourcedId));

  // Uniqueness is always local to the files present in this payload.
  validateUniqueIds("academicSessions.csv", dataset.academicSessions, errors);
  validateUniqueIds("orgs.csv", dataset.orgs, errors);
  validateUniqueIds("courses.csv", dataset.courses, errors);
  validateUniqueIds("classes.csv", dataset.classes, errors);
  validateUniqueIds("users.csv", dataset.users, errors);
  validateUniqueIds("roles.csv", dataset.roles, errors);
  validateUniqueIds("enrollments.csv", dataset.enrollments, errors);

  for (const [index, session] of dataset.academicSessions.entries()) {
    if (shouldReportMissingReference(options, sessionIds, session.parentSourcedId)) {
      addMissing(errors, "academicSessions.csv", index, "parentSourcedId", session.parentSourcedId);
    }
  }

  for (const [index, org] of dataset.orgs.entries()) {
    if (shouldReportMissingReference(options, orgIds, org.parentSourcedId)) {
      addMissing(errors, "orgs.csv", index, "parentSourcedId", org.parentSourcedId);
    }
  }

  for (const [index, course] of dataset.courses.entries()) {
    if (shouldReportMissingReference(options, sessionIds, course.schoolYearSourcedId)) {
      addMissing(errors, "courses.csv", index, "schoolYearSourcedId", course.schoolYearSourcedId);
    }
    if (shouldReportMissingReference(options, orgIds, course.orgSourcedId)) {
      addMissing(errors, "courses.csv", index, "orgSourcedId", course.orgSourcedId);
    }
  }

  for (const [index, classRow] of dataset.classes.entries()) {
    if (shouldReportMissingReference(options, courseIds, classRow.courseSourcedId)) {
      addMissing(errors, "classes.csv", index, "courseSourcedId", classRow.courseSourcedId);
    }
    if (shouldReportMissingReference(options, schoolIds, classRow.schoolSourcedId)) {
      addMissing(errors, "classes.csv", index, "schoolSourcedId", classRow.schoolSourcedId);
    }
    for (const termId of splitIds(classRow.termSourcedIds)) {
      if (shouldReportMissingReference(options, sessionIds, termId)) {
        addMissing(errors, "classes.csv", index, "termSourcedIds", termId);
      }
    }
  }

  for (const [index, user] of dataset.users.entries()) {
    for (const orgId of splitIds(user.orgSourcedIds)) {
      if (shouldReportMissingReference(options, orgIds, orgId)) {
        addMissing(errors, "users.csv", index, "orgSourcedIds", orgId);
      }
    }
    for (const agentId of splitIds(user.agentSourcedIds)) {
      if (shouldReportMissingReference(options, userIds, agentId)) {
        addMissing(errors, "users.csv", index, "agentSourcedIds", agentId);
      }
    }
  }

  for (const [index, role] of dataset.roles.entries()) {
    if (shouldReportMissingReference(options, userIds, role.userSourcedId)) {
      addMissing(errors, "roles.csv", index, "userSourcedId", role.userSourcedId);
    }
    if (shouldReportMissingReference(options, orgIds, role.orgSourcedId)) {
      addMissing(errors, "roles.csv", index, "orgSourcedId", role.orgSourcedId);
    }
  }

  for (const [index, enrollment] of dataset.enrollments.entries()) {
    if (shouldReportMissingReference(options, classIds, enrollment.classSourcedId)) {
      addMissing(errors, "enrollments.csv", index, "classSourcedId", enrollment.classSourcedId);
    }
    if (shouldReportMissingReference(options, schoolIds, enrollment.schoolSourcedId)) {
      addMissing(errors, "enrollments.csv", index, "schoolSourcedId", enrollment.schoolSourcedId);
    }
    if (shouldReportMissingReference(options, userIds, enrollment.userSourcedId)) {
      addMissing(errors, "enrollments.csv", index, "userSourcedId", enrollment.userSourcedId);
    }
  }
}

function shouldReportMissingReference(
  options: { allowExternalReferences: boolean },
  knownIds: ReadonlySet<string>,
  value: string
): boolean {
  return value !== "" && !options.allowExternalReferences && !knownIds.has(value);
}

function idSet(rows: readonly { sourcedId: string }[]): Set<string> {
  return new Set(rows.map((row) => row.sourcedId));
}

function splitIds(value: string | readonly string[]): string[] {
  return typeof value === "string" ? (value ? value.split(",").filter(Boolean) : []) : [...value];
}

function validateUniqueIds(
  file: string,
  rows: readonly { sourcedId: string }[],
  errors: ValidationError[]
) {
  const seen = new Set<string>();
  for (const [index, row] of rows.entries()) {
    if (seen.has(row.sourcedId)) {
      errors.push({
        file,
        row: index + 2,
        field: "sourcedId",
        code: "duplicate_sourced_id",
        message: `Duplicate sourcedId ${row.sourcedId}`
      });
    }
    seen.add(row.sourcedId);
  }
}

function addMissing(
  errors: ValidationError[],
  file: string,
  zeroBasedIndex: number,
  field: string,
  value: string
) {
  errors.push({
    file,
    row: zeroBasedIndex + 2,
    field,
    code: "missing_reference",
    message: `${field} references missing sourcedId ${value}`
  });
}

export type ValidatedRows =
  | AcademicSessionRow
  | OrgRow
  | CourseRow
  | ClassRow
  | UserRow
  | RoleRow
  | EnrollmentRow;
