import { expect, test } from "vitest";
import {
  createOneRoster12BulkZip,
  parseOneRoster12BulkZip
} from "../src/bulk-rostering.js";
import { generateOneRosterDataset } from "../src/generator.js";
import { parseOneRosterZip } from "../src/parser.js";
import { createOneRosterZip } from "../src/writer.js";

function roster() {
  return generateOneRosterDataset({
    counts: {
      districts: 1,
      schoolsPerDistrict: 1,
      studentsPerSchool: 1,
      parentsPerStudent: 1,
      teachersPerSchool: 1,
      adminsPerSchool: 1,
      coursesPerSchool: 1,
      classesPerSchool: 1
    }
  });
}

test("writes OneRoster 1.2 roster headers and the complete binding manifest", async () => {
  const dataset = roster();
  const result = parseOneRoster12BulkZip(
    createOneRoster12BulkZip(dataset).toBuffer()
  );
  expect(result.valid).toBe(true);
  if (!result.valid) return;
  expect(result.files.map((file) => file.name)).toEqual([
    "manifest.csv",
    "academicSessions.csv",
    "orgs.csv",
    "courses.csv",
    "classes.csv",
    "users.csv",
    "roles.csv",
    "enrollments.csv"
  ]);
  const users = result.files.find((file) => file.name === "users.csv");
  expect(users?.headers).toEqual([
    "sourcedId",
    "status",
    "dateLastModified",
    "enabledUser",
    "username",
    "userIds",
    "givenName",
    "familyName",
    "middleName",
    "identifier",
    "email",
    "sms",
    "phone",
    "agentSourcedIds",
    "grades",
    "password",
    "userMasterIdentifier",
    "preferredGivenName",
    "preferredMiddleName",
    "preferredFamilyName",
    "primaryOrgSourcedId",
    "pronouns"
  ]);
  expect(users?.rows[0]).toMatchObject({
    status: "",
    dateLastModified: "",
    primaryOrgSourcedId: dataset.orgs[1]?.sourcedId
  });
  expect(
    result.files.find((file) => file.name === "roles.csv")?.headers.at(-1)
  ).toBe("userProfileSourcedId");
  const manifest = Object.fromEntries(
    result.files[0]!.rows.map(({ propertyName, value }) => [
      propertyName,
      value
    ])
  );
  expect(manifest).toMatchObject({
    "manifest.version": "1.0",
    "oneroster.version": "1.2",
    "file.users": "bulk",
    "file.scoreScales": "absent",
    "file.userResources": "absent",
    "file.resultScoreScales": "absent"
  });
  expect(manifest["file.resultStatuses"]).toBeUndefined();
  expect(manifest["file.componentResources"]).toBeUndefined();
  expect(
    (await parseOneRosterZip(createOneRosterZip(dataset).toBuffer())).valid
  ).toBe(true);
});

test("accepts an org-only bulk ZIP and rejects a bulk ZIP with missing dependencies", () => {
  const orgsOnly = roster();
  orgsOnly.academicSessions = [];
  orgsOnly.courses = [];
  orgsOnly.classes = [];
  orgsOnly.users = [];
  orgsOnly.roles = [];
  orgsOnly.enrollments = [];
  const subset = parseOneRoster12BulkZip(
    createOneRoster12BulkZip(orgsOnly).toBuffer()
  );
  expect(subset.valid).toBe(true);
  if (subset.valid) {
    expect(subset.files.map((file) => file.name)).toEqual([
      "manifest.csv",
      "orgs.csv"
    ]);
    expect(subset.files[0]?.rows).toContainEqual({
      propertyName: "file.enrollments",
      value: "absent"
    });
  }

  const broken = roster();
  broken.courses = [];
  const result = parseOneRoster12BulkZip(
    createOneRoster12BulkZip(broken).toBuffer()
  );
  expect(result).toMatchObject({
    valid: false,
    errors: expect.arrayContaining([
      expect.objectContaining({
        file: "classes.csv",
        code: "missing_reference"
      })
    ])
  });
});
