import type { AuthoredFileSet } from "@nicelion/oneroster-ts";
import { z } from "zod";
import type { RosterRow } from "./changes.js";
import type { Result } from "./config.js";
import { identitySpaces, type IdReservations } from "./identity.js";
import type { OperationContext } from "./scenario.js";

/** Explicit removal from a saved roster, including required dependents. */
export interface RecordDeletion {
  /** Delete the record and retire its ID. */
  kind: "delete";
  /** Identity space of the target. */
  file: keyof IdReservations;
  /** Existing record identifier. */
  sourcedId: string;
}

/** One retired record retained for delta export. */
export interface DeletionFact {
  /** Identity space of the retired record. */
  file: keyof IdReservations;
  /** Retired ID, still reserved on this branch. */
  sourcedId: string;
  /** Final complete bulk row immediately before removal. */
  row: RosterRow;
  /** UTC timestamp of removal. */
  modifiedAt: string;
  /** Parent revision of the deleting scenario. */
  sourceRevisionId: string;
}

const schema = z.strictObject({
  kind: z.literal("delete"), file: z.enum(identitySpaces), sourcedId: z.string().min(1)
});

export function recordDeletion(context: OperationContext, file: keyof IdReservations, row: RosterRow) {
  (context.draft.deletions ??= []).push({
    file, sourcedId: row.sourcedId, row: structuredClone(row),
    modifiedAt: context.modifiedAt, sourceRevisionId: context.source.revisionId
  });
}

// Operate on a private copy. Callers validate the complete result with the CSV binding.
export function removeRecord(
  roster: AuthoredFileSet, file: keyof IdReservations, sourcedId: string,
  onRemove?: (file: keyof IdReservations, row: RosterRow) => void
): Result<void> {
  const { files } = roster;
  if (!files[file]?.rows.some(row => row.sourcedId === sourcedId)) return {
    valid: false, diagnostics: [{ severity: "error", code: "unknown_record", path: "sourcedId",
      message: "Choose an existing record in " + file + "." }]
  };
  const removed = new Set<RosterRow>();
  for (const row of files[file]!.rows) if (row.sourcedId === sourcedId) removed.add(row);
  if (file === "users.csv") {
    for (const name of ["roles.csv", "enrollments.csv"] as const) {
      for (const row of files[name]?.rows ?? []) if (row.userSourcedId === sourcedId) removed.add(row);
    }
    for (const user of files["users.csv"]!.rows) {
      if (!removed.has(user) && user.agentSourcedIds?.includes(sourcedId)) {
        user.agentSourcedIds = user.agentSourcedIds.filter(id => id !== sourcedId);
      }
    }
  }
  for (const name of identitySpaces) {
    const part: { rows: readonly RosterRow[] } | undefined = files[name];
    if (!part) continue;
    const retained = part.rows.filter(row => {
      if (!removed.has(row)) return true;
      onRemove?.(name, row);
      return false;
    });
    if (!retained.length) delete files[name];
    else if (retained.length !== part.rows.length) part.rows = retained;
  }
  return { valid: true, diagnostics: [], data: undefined };
}

export function deleteRecord(context: OperationContext, operation: RecordDeletion) {
  if (!schema.safeParse(operation).success) return context.fail("invalid_operation", "Invalid record deletion.");
  const result = removeRecord(context.draft.roster, operation.file, operation.sourcedId,
    (file, row) => recordDeletion(context, file, row));
  for (const { code, message, path } of result.diagnostics) context.fail(code, message, path);
}
