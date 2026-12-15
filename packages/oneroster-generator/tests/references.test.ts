import { expect, it } from "vitest";
import { createOneRoster } from "@nicelion/oneroster-ts";
import { createDistrict, generateStudents, openDistrict, type Result, type Scenario } from "../src/index.js";

function unwrap<T>(result: Result<T>) {
  if (!result.valid) throw Error(JSON.stringify(result.diagnostics));
  return result.data;
}

const dates = { effectiveDate: "2025-10-01", modifiedAt: "2025-10-01T12:00:00.000Z" };
const school = { kind: "create-school", name: "West Annex", abbreviation: "WA", ref: "newWest" } as const;
const students = generateStudents({ school: { ref: "newWest" }, count: 5 });

it("opens a new school and admits five students in one replayable revision", () => {
  const district = unwrap(createDistrict({
    district: { sourcedId: "001" }, schools: [{ abbreviation: "E" }],
    defaults: {
      counts: { students: 0, parentsPerStudent: 0, admins: 0, teachers: 0 },
      emails: { student: "{sourcedId}@{schoolAbbreviation}.test" }
    },
    idFormats: {
      school: { kind: "template", template: "{schoolAbbreviation}-{sequence}" },
      student: { kind: "sequence", prefix: "p-", padding: 2 }
    }
  }));
  const scenario: Scenario = { ...dates, operations: [school, students] };
  const preview = unwrap(district.preview(scenario));
  expect(preview.summary).toMatchObject({
    "orgs.csv": { added: 1 }, "users.csv": { added: 5 }, "roles.csv": { added: 5 }
  });
  expect(preview.resolvedOperations).toMatchObject([{ sourcedId: "WA-1" }, { school: "WA-1" }]);
  expect(unwrap(district.preview({ ...dates, operations: preview.resolvedOperations })).snapshot).toEqual(preview.snapshot);
  const saved = unwrap(district.commit(JSON.parse(JSON.stringify(preview))));
  const reopened = unwrap(openDistrict(JSON.parse(JSON.stringify(saved))));
  expect(reopened.current.revision).toBe(1);
  const csv = createOneRoster({ version: "1.2" });
  const files = unwrap(csv.parse(unwrap(csv.write(reopened.current.roster, "zip")))).files;
  expect(files["orgs.csv"]!.rows.at(-1)).toMatchObject({ sourcedId: "WA-1", name: "West Annex", parentSourcedId: "001" });
  for (const [i, sourcedId] of ["p-01", "p-02", "p-03", "p-04", "p-05"].entries()) {
    expect(files["users.csv"]!.rows[i]).toMatchObject({ sourcedId, email: sourcedId + "@wa.test", primaryOrgSourcedId: "WA-1" });
    expect(files["roles.csv"]!.rows[i]).toMatchObject({
      userSourcedId: sourcedId, orgSourcedId: "WA-1", role: "student", beginDate: dates.effectiveDate
    });
  }
});
