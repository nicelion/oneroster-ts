import { metadataKey, invalidText } from "./csv.js";
import type { Issue, Report } from "./diagnostics.js";
import { references, schemas, type DataFilename, type Mode, type SupportedFile } from "./schema.js";

interface Reference {
  id: string;
  target: DataFilename;
  mode: Mode;
  record: number;
  field: string;
  issue: Issue;
}

export class Records {
  private ids = new Map<DataFilename, Set<string>>();
  private bulkUsers = new Map<string, number>();
  private usersWithRoles = new Set<string>();
  private profileUsers = new Map<string, string>();
  private roleProfiles: { profile: string; user: string; record: number }[] = [];
  private references: Reference[] = [];

  constructor(private report: Report) {}

  read(name: SupportedFile, input: { record: number; values: Record<string, unknown> }[]) {
    const issue = this.report.file(name);
    const ids = new Set<string>();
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
      ids.add(sourcedId);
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
      if (name === "users.csv" && effective === "bulk") this.bulkUsers.set(sourcedId, record);
      if ("profileType" in row) this.profileUsers.set(sourcedId, row.userSourcedId);
      if ("roleType" in row) {
        if (status !== "tobedeleted") this.usersWithRoles.add(row.userSourcedId);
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
            this.references.push({ id, target, mode: effective, record, field, issue });
        }
      }
    }
    return { rows, mode: mode ?? "bulk" };
  }

  resolve() {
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
    for (const { id, target, mode, record, field, issue } of this.references) {
      if (this.ids.get(target)?.has(id)) continue;
      if (mode === "bulk") {
        issue("missing_reference", `Missing target in ${target}.`, record, field);
      } else {
        issue("unresolved_reference", `External reference to ${target}.`, record, field, "warning");
      }
    }
  }
}
