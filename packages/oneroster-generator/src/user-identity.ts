import { recordDeletion, validateRepairs } from "./deletion.js";
import { AddressRegistry } from "./addresses.js";
import { z } from "zod";
import type { OperationContext } from "./scenario.js";

/** Edit just the email address, leaving the login intact. */
export interface EmailChange {
  /** Select an email change. */
  kind: "change-email";
  /** Existing user sourced ID. */
  userId: string;
  /** Exact replacement address. */
  email: string;
}

/** Change the login independently of the address. */
export interface UsernameChange {
  /** Select a username change. */
  kind: "change-username";
  /** Existing user sourced ID. */
  userId: string;
  /** Exact replacement login. */
  username: string;
}

/** Retire a user ID and repair references while preserving unrelated identity fields. */
export interface UserIdReplacement {
  /** Explicitly replace the sourced ID. */
  kind: "replace-user-id";
  /** Current user sourced ID. */
  userId: string;
  /** Unused ID in the district's shared user namespace. */
  newSourcedId: string;
  /** Expected importer behavior, retained in the scenario for review. */
  receiverExpectation: string;
}

const required = z.string().min(1);
const schema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("replace-user-id"), userId: required, newSourcedId: z.string().trim().min(1),
    receiverExpectation: z.string().trim().min(1)
  }),
  z.strictObject({ kind: z.literal("change-email"), userId: required, email: required }),
  z.strictObject({ kind: z.literal("change-username"), userId: required, username: required })
]);

export function changeIdentity(context: OperationContext, operation: EmailChange | UsernameChange | UserIdReplacement) {
  const { draft, fail } = context;
  const parsed = schema.safeParse(operation);
  if (!parsed.success) return fail("invalid_operation", "Supply a valid identity change.", parsed.error.issues[0]?.path.join("."));
  const { userId } = operation;
  const users = draft.roster.files["users.csv"]?.rows ?? [];
  const user = users.find(row => row.sourcedId === userId);
  if (!user) return fail("unknown_user", "Choose a user from this roster.", "userId");
  if (operation.kind === "replace-user-id") {
    const { newSourcedId } = operation;
    const { files } = draft.roster;
    if (context.conflicts.has("replacement:" + userId))
      return fail("operation_conflict", "Replace a user's ID only once per scenario.", "userId");
    context.ids.reserveInSpace("users.csv", newSourcedId, "operations[" + context.index + "].newSourcedId");
    // Selections can still refer to the source revision. Retain both keys.
    context.conflicts.add("replacement:" + userId);
    for (const key of ["replacement", "email", "username", "transfer", "placement", "enrollment-change",
      "staff-change", "advance", "departure", "enable", "access"]) {
      if (context.conflicts.has(key + ":" + userId)) context.conflicts.add(key + ":" + newSourcedId);
    }
    recordDeletion(context, "users.csv", user);
    user.sourcedId = newSourcedId;
    for (const row of users) {
      if (row.agentSourcedIds?.includes(userId))
        row.agentSourcedIds = row.agentSourcedIds.map(id => id === userId ? newSourcedId : id);
    }
    for (const file of ["roles.csv", "enrollments.csv"] as const) {
      for (const row of files[file]?.rows ?? []) {
        if (row.userSourcedId === userId) row.userSourcedId = newSourcedId;
      }
    }
    return validateRepairs(context);
  }
  const field = operation.kind === "change-email" ? "email" : "username";
  const value = operation.kind === "change-email" ? operation.email : operation.username;
  const key = field + ":" + userId;
  if (context.conflicts.has(key)) return fail("operation_conflict", "Choose the value only once per user.", field);
  if (user[field] === value) return fail("identity_unchanged", "Choose a different value.", field);
  const school = draft.settings.schools.find(row => row.sourcedId === user.primaryOrgSourcedId);
  const existing = users.filter(row => row !== user).map(row => row[field] ?? "");
  const checked = new AddressRegistry(field, existing).allocate({
    template: "", override: value, collisionPolicy: (school ?? draft.settings.defaults).collisionPolicy
  });
  if (!checked.valid) {
    for (const issue of checked.diagnostics) fail(issue.code, issue.message, field);
    return;
  }
  context.conflicts.add(key);
  user[field] = value;
}
