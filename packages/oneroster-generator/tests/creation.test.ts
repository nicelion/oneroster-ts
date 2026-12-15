import { expect, it } from "vitest";
import { createOneRoster } from "@nicelion/oneroster-ts";
import { createRecords, generateStudents, generateParents, generateStaff, generateFileSet, resolveConfig, type Result } from "../src/index.js";

function unwrap<T>(result: Result<T>) {
  if (!result.valid) throw Error(JSON.stringify(result.diagnostics));
  return result.data;
}

const csv = createOneRoster({ version: "1.2" });
const counts = { students: 500, parentsPerStudent: 1, teachers: 0, admins: 0, classes: 1 };
const student = { sourcedId: "0017", givenName: "Alex", familyName: "Lee, Jr.", email: "A.Lee@example.org" };

it("fixes one student among 500 without shifting neighboring records or breaking relationships", () => {
  const control = unwrap(generateFileSet({ schools: [{ counts }] }));
  const roster = unwrap(generateFileSet({ schools: [{
    counts, overrides: { students: [{ index: 249, ...student, grade: "12" }] }
  }] }));
  const files = unwrap(csv.parse(unwrap(csv.write(roster, "zip")))).files;
  const users = files["users.csv"]!.rows;
  expect(users).toHaveLength(1000);
  expect(users[499]).toMatchObject({ ...student, grades: ["12"], agentSourcedIds: ["parent-250"] });
  expect(users[498]).toMatchObject({ sourcedId: "parent-250", agentSourcedIds: ["0017"] });
  expect(files["roles.csv"]!.rows[499]).toMatchObject({ userSourcedId: "0017", role: "student" });
  expect(files["enrollments.csv"]!.rows[249]).toMatchObject({ userSourcedId: "0017" });
  for (const index of [497, 501]) {
    expect(roster.files["users.csv"]!.rows[index]).toEqual(control.files["users.csv"]!.rows[index]);
  }
});

it("reports duplicate and out-of-range indexes and ineligible grades at the override", () => {
  const overrides = { students: [{ index: 0 }, { index: 0, grade: "08" }], parents: [{ index: 500 }] };
  const result = generateFileSet({ schools: [{ counts, overrides }] });
  expect(result).toMatchObject({ valid: false, diagnostics: [
    { code: "duplicate_index", path: "schools[0].overrides.students[1].index" },
    { code: "invalid_grade", path: "schools[0].overrides.students[1].grade" },
    { code: "invalid_index", path: "schools[0].overrides.parents[0].index" }
  ] });
});

const config = { schools: [{ sourcedId: "east", counts: { ...counts, students: 1 }, domain: "east.test" }] };
function context() {
  return { settings: unwrap(resolveConfig(config)), roster: unwrap(generateFileSet(config)) };
}

it("adds only requested students, parents and dated assignments to supplied records", () => {
  const source = context();
  const operation = generateStudents({ school: "east", count: 2, grade: "10", parentsPerStudent: 1,
    classIds: ["class-1-1"], overrides: [{ index: 0, ...student, grade: "11" }] });
  const result = unwrap(createRecords(source, JSON.parse(JSON.stringify(operation)), "2025-10-01"));
  const files = unwrap(csv.parse(unwrap(csv.write(result.roster, "zip")))).files;
  expect(source.roster.files["users.csv"]!.rows).toHaveLength(2);
  expect(files["users.csv"]!.rows.slice(2)).toMatchObject([
    { sourcedId: "parent-2", agentSourcedIds: ["0017"] },
    { ...student, grades: ["11"], agentSourcedIds: ["parent-2"] },
    { sourcedId: "parent-3", email: expect.stringMatching(/@east.test$/) },
    { grades: ["10"], email: expect.stringMatching(/@east.test$/) }
  ]);
  expect(files["roles.csv"]!.rows[3]).toMatchObject({ userSourcedId: "0017", beginDate: "2025-10-01" });
  expect(files["enrollments.csv"]!.rows[1]).toMatchObject({ userSourcedId: "0017", beginDate: "2025-10-01" });
  expect(result.reservations["users.csv"]).toContain("0017");
  for (const invalid of [{ school: "missing" }, { classIds: ["missing"] }]) {
    expect(createRecords(source, { ...operation, ...invalid })).toMatchObject({ valid: false });
  }
});

it("links a new parent to an existing student and gives staff their requested school role", () => {
  const source = context();
  const parent = generateParents({ school: "east", count: 1, studentIds: ["student-1"],
    overrides: [{ index: 0, givenName: "Ada", username: "AdaP" }] });
  const linked = unwrap(createRecords(source, parent));
  const staff = generateStaff({ school: "east", count: 1, role: "aide", classIds: ["class-1-1"] });
  const updated = unwrap(createRecords(linked, staff, "2025-10-01"));
  const files = unwrap(csv.parse(unwrap(csv.write(updated.roster, "zip")))).files;
  expect(files["users.csv"]!.rows[1]!.agentSourcedIds).toEqual(["parent-1", "parent-2"]);
  expect(files["users.csv"]!.rows[2]).toMatchObject({ givenName: "Ada", username: "AdaP", agentSourcedIds: ["student-1"] });
  expect(files["roles.csv"]!.rows[3]).toMatchObject({ role: "aide", beginDate: "2025-10-01" });
  expect(files["enrollments.csv"]!.rows[1]).toMatchObject({ role: "ext:aide" });
  expect(createRecords(source, { ...parent, studentIds: ["parent-1"] })).toMatchObject({ valid: false });
  expect(createRecords(source, { ...staff, role: "counselor" })).toMatchObject({ valid: false });
});
