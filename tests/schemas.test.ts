import { describe, expect, expectTypeOf, it } from "vitest";
import { manifestRowSchema, sourcedIdSchema, userRowSchema, type ManifestRow } from "../src/schemas.js";

describe("schemas", () => {
  it("brands CSV-safe sourcedIds", () => {
    expect(sourcedIdSchema.parse("district-1")).toBe("district-1");
  });

  it("rejects unsafe sourcedIds", () => {
    expect(() => sourcedIdSchema.parse("district 1")).toThrow();
  });

  it("types manifest property names as OneRoster literals", () => {
    expectTypeOf<ManifestRow["propertyName"]>().toEqualTypeOf<
      | "manifest.version"
      | "oneroster.version"
      | "file.academicSessions"
      | "file.categories"
      | "file.classes"
      | "file.classResources"
      | "file.courses"
      | "file.courseResources"
      | "file.demographics"
      | "file.enrollments"
      | "file.lineItems"
      | "file.orgs"
      | "file.resources"
      | "file.results"
      | "file.resultStatuses"
      | "file.roles"
      | "file.users"
      | "file.userProfiles"
      | "file.componentResources"
      | "source.systemName"
      | "source.systemCode"
    >();
  });

  it("rejects unknown manifest property names", () => {
    expect(() => manifestRowSchema.parse({ propertyName: "file.unknown", value: "bulk" })).toThrow();
  });

  it("decodes OneRoster list fields into arrays", () => {
    const row = userRowSchema.parse({
      sourcedId: "student-1",
      status: "",
      dateLastModified: "",
      enabledUser: "true",
      orgSourcedIds: "school-1",
      role: "student",
      username: "student-1",
      userIds: "",
      givenName: "Test",
      familyName: "Student",
      middleName: "",
      identifier: "",
      email: "student-1@example.edu",
      sms: "",
      phone: "",
      agentSourcedIds: "parent-1,parent-2",
      grades: "09,10",
      password: ""
    });

    expect(row.orgSourcedIds).toEqual(["school-1"]);
    expect(row.agentSourcedIds).toEqual(["parent-1", "parent-2"]);
    expect(row.grades).toEqual(["09", "10"]);
  });
});
