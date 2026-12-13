import { ScaleChecks } from "./scales.js";
import { EnrollmentChecks } from "./enrollments.js";
import { requiredTargetType } from "./academic.js";
import { metadataKey, invalidText } from "./csv.js";
import type { Issue, Report } from "./diagnostics.js";
import { references, schemas, type DataFilename, type Mode, type SupportedFile } from "./schema.js";

/** Known receiver records by filename. Parsed and authored file sets can be passed directly. */
export interface ReceiverSnapshot {
  files: Partial<Record<DataFilename, { rows: readonly { sourcedId: string }[] }>>;
}

export function indexSnapshot(snapshot: ReceiverSnapshot) {
  const ids = new Map<string, Set<string>>();
  for (const [name, file] of Object.entries(snapshot.files)) {
    if (file) ids.set(name, new Set(file.rows.map((row) => row.sourcedId)));
  }
  return ids;
}

interface Reference {
  id: string;
  target: DataFilename;
  targetType?: string;
  mode: Mode;
  record: number;
  field: string;
  issue: Issue;
}

export class Records {
  private enrollments = new EnrollmentChecks();
  private ids = new Map<DataFilename, Map<string, string | undefined>>();
  private bulkUsers = new Map<string, number>();
  private usersWithRoles = new Set<string>();
  private profileUsers = new Map<string, string>();
  private roleProfiles: { profile: string; user: string; record: number }[] = [];
  private students = new Set<string>();
  private lineItems = new Map<
    string,
    { classSourcedId: string; resultValueMin?: number; resultValueMax?: number }
  >();
  private scales = new ScaleChecks();
  private results: {
    sourcedId: string;
    textScore?: string;
    lineItemSourcedId: string;
    classSourcedId?: string;
    score?: number;
    record: number;
  }[] = [];
  private references: Reference[] = [];

  constructor(private report: Report) {}

  read(name: SupportedFile, input: { record: number; values: Record<string, unknown> }[]) {
    const issue = this.report.file(name);
    const ids = new Map<string, string | undefined>();
    this.ids.set(name, ids);
    const rows = [];
    const primaryRoles = new Set<string>();
    let mode: Mode | undefined;
    for (const { record, values } of input) {
      for (const [key, value] of Object.entries(values)) {
        if (metadataKey.test(key)) {
          if (value !== undefined && typeof value !== "string")
            issue("invalid_field", "Metadata must be text.", record, key);
        } else if (!Object.hasOwn(schemas[name].shape, key)) {
          issue("unknown_field", "Unexpected column.", record);
        }
        if (invalidText.test(key) || (typeof value === "string" && invalidText.test(value))) {
          issue("invalid_character", "Expected Unicode text without carriage returns.", record);
        }
      }
      const result = schemas[name].safeParse(values);
      if (!result.success) {
        for (const error of result.error.issues) {
          issue("invalid_field", "Invalid or missing field.", record, error.path[0]?.toString());
        }
        continue;
      }
      const { sourcedId, status, dateLastModified } = result.data;
      if (ids.has(sourcedId)) issue("duplicate_id", "Repeated sourcedId.", record, "sourcedId");
      ids.set(sourcedId, "type" in result.data ? result.data.type : undefined);
      if (!!status !== !!dateLastModified) {
        issue(
          "incomplete_mode",
          "Status and modification timestamp must be supplied together.",
          record,
          status ? "dateLastModified" : "status"
        );
        continue;
      }
      const effective = status ? "delta" : "bulk";
      mode ??= effective;
      if (mode !== effective) issue("mixed_modes", "All records must use the same mode.", record, "status");

      const metadata = Object.fromEntries(Object.entries(values).filter(([key]) => metadataKey.test(key)));
      const row = { ...result.data, ...metadata };
      rows.push(row);
      if ("scoreScaleValue" in row) this.scales.add(row);
      if ("scoreScaleSourcedId" in row) this.scales.link(row);
      if ("assignDate" in row) this.lineItems.set(sourcedId, row);
      if ("scoreStatus" in row) this.results.push({ ...row, record });
      if ("termSourcedIds" in row) this.enrollments.classes.set(sourcedId, row.termSourcedIds);
      if ("schoolYear" in row) this.enrollments.terms.set(sourcedId, row);
      if ("classSourcedId" in row && "role" in row) this.enrollments.rows.push({ row, record });
      if (name === "users.csv" && effective === "bulk") this.bulkUsers.set(sourcedId, record);
      if ("profileType" in row) this.profileUsers.set(sourcedId, row.userSourcedId);
      if ("roleType" in row) {
        if (status !== "tobedeleted") {
          this.usersWithRoles.add(row.userSourcedId);
          if (row.role === "student") this.students.add(row.userSourcedId);
        }
        if (row.userProfileSourcedId)
          this.roleProfiles.push({ profile: row.userProfileSourcedId, user: row.userSourcedId, record });
      }
      if ("roleType" in row && row.roleType === "primary" && status !== "tobedeleted") {
        const key = JSON.stringify([row.userSourcedId, row.orgSourcedId]);
        if (primaryRoles.has(key))
          issue(
            "duplicate_primary",
            "Only one primary role per user and organization is allowed.",
            record,
            "roleType"
          );
        primaryRoles.add(key);
      }
      for (const [field, target] of Object.entries(references[name])) {
        const value = (row as Record<string, unknown>)[field];
        for (const id of Array.isArray(value) ? value : [value]) {
          if (typeof id === "string")
            this.references.push({
              id,
              target,
              targetType: requiredTargetType(name, field),
              mode: effective,
              record,
              field,
              issue
            });
        }
      }
    }
    return { rows, mode: mode ?? "bulk" };
  }

  resolve(receiver?: ReturnType<typeof indexSnapshot>) {
    for (const { sourcedId, textScore, lineItemSourcedId, classSourcedId, score, record } of this.results) {
      if (textScore && !this.scales.accepts(sourcedId, lineItemSourcedId, textScore)) {
        this.report.file("results.csv")(
          "score_scale_mismatch",
          "Text score must occur in an assigned scale.",
          record,
          "textScore"
        );
      }
      const item = this.lineItems.get(lineItemSourcedId);
      if (item && classSourcedId && item.classSourcedId !== classSourcedId) {
        this.report.file("results.csv")(
          "class_mismatch",
          "Result and line item must identify the same class.",
          record,
          "classSourcedId"
        );
      }
      if (
        item &&
        score !== undefined &&
        (score < (item.resultValueMin ?? -Infinity) || score > (item.resultValueMax ?? Infinity))
      ) {
        this.report.file("results.csv")(
          "score_out_of_range",
          "Score falls outside the line item bounds.",
          record,
          "score"
        );
      }
    }
    this.enrollments.resolve(this.report.file("enrollments.csv"));
    for (const { profile, user, record } of this.roleProfiles) {
      const owner = this.profileUsers.get(profile);
      if (owner && owner !== user)
        this.report.file("roles.csv")(
          "profile_user_mismatch",
          "Role and profile must identify the same user.",
          record,
          "userProfileSourcedId"
        );
    }
    for (const [user, record] of this.bulkUsers) {
      if (!this.usersWithRoles.has(user))
        this.report.file("users.csv")(
          "missing_role",
          "Bulk user requires a role in roles.csv.",
          record,
          "sourcedId"
        );
    }
    for (const { id, target, targetType, mode, record, field, issue } of this.references) {
      const targets = this.ids.get(target);
      if (targets?.has(id)) {
        if (field === "studentSourcedId" && mode === "bulk" && !this.students.has(id))
          issue("invalid_reference_type", "Expected a user with a student role.", record, field);
        if (targetType && targets.get(id) !== targetType)
          issue("invalid_reference_type", `Expected a ${targetType} in ${target}.`, record, field);
        continue;
      }
      if (mode === "delta" && receiver?.get(target)?.has(id)) continue;
      if (mode === "bulk" || receiver) {
        issue("missing_reference", `Missing target in ${target}.`, record, field);
      } else {
        issue("unresolved_reference", `External reference to ${target}.`, record, field, "warning");
      }
    }
  }
}
