import { expect, it } from "vitest";
import { createOneRoster } from "@nicelion/oneroster-ts";
import { createDistrict, createRecords, generateStudents, openDistrict, type Result } from "../src/index.js";

function unwrap<T>(result: Result<T>): T {
  if (!result.valid) throw Error(JSON.stringify(result.diagnostics));
  return result.data;
}

const config = { schools: [{ sourcedId: "east", counts: {
  students: 2, teachers: 1, parentsPerStudent: 1, admins: 0, classes: 1, courses: 1
} }] };
const dates = { effectiveDate: "2025-10-02", modifiedAt: "2025-10-02T12:00:00.000Z" };
const remove = { kind: "delete", file: "users.csv", sourcedId: "student-1" } as const;

it("previews student dependencies, commits complete removals and reserves IDs after resume", () => {
  const session = unwrap(createDistrict(config));
  const source = session.current;
  const preview = unwrap(session.preview({ ...dates, operations: [remove] }));
  expect(session.current).toBe(source);
  expect(preview.summary).toMatchObject({
    "users.csv": { removed: 1, updated: 1, unchanged: 3 },
    "roles.csv": { removed: 1 }, "enrollments.csv": { removed: 1 }
  });
  expect(preview.changes.find(c => c.sourcedId === "parent-1")).toMatchObject({
    before: { agentSourcedIds: ["student-1"] }, after: { agentSourcedIds: [] }
  });
  const saved = unwrap(session.commit(preview));
  expect(saved.deletions).toHaveLength(3);
  for (const file of ["users.csv", "roles.csv", "enrollments.csv"] as const) {
    const row = source.roster.files[file]!.rows.find(row =>
      ("userSourcedId" in row ? row.userSourcedId : row.sourcedId) === "student-1")!;
    expect(preview.changes).toContainEqual({ file, sourcedId: row.sourcedId, before: row });
    expect(saved.deletions).toContainEqual({
      file, sourcedId: row.sourcedId, row, sourceRevisionId: source.revisionId, modifiedAt: dates.modifiedAt
    });
    expect(saved.reservations[file]).toContain(row.sourcedId);
  }
  const csv = createOneRoster({ version: "1.2" });
  const parsed = unwrap(csv.parse(unwrap(csv.write(saved.roster, "zip"))));
  expect(parsed.files["users.csv"]!.rows.map(row => row.sourcedId)).not.toContain("student-1");
  const resumed = unwrap(openDistrict(JSON.parse(JSON.stringify(saved)))).current;
  expect(createRecords(resumed, generateStudents({
    school: "east", count: 1, overrides: [{ index: 0, sourcedId: "student-1" }]
  }))).toMatchObject({ valid: false, diagnostics: [{ code: "conflicting_input" }] });
});
