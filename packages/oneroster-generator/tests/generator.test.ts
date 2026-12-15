import { describe, expect, it } from "vitest";
import { createOneRoster } from "@nicelion/oneroster-ts";
import { generateOneRosterFileSet } from "../src/index.js";

const binding = createOneRoster({ version: "1.2" });
const smallConfig = {
  seed: 123,
  counts: {
    districts: 1,
    schoolsPerDistrict: 1,
    studentsPerSchool: 2,
    teachersPerSchool: 1,
    adminsPerSchool: 1,
    parentsPerStudent: 1,
    coursesPerSchool: 2,
    classesPerSchool: 2
  }
};

describe("generateOneRosterFileSet", () => {
  it("generates deterministic datasets", () => {
    expect(generateOneRosterFileSet(smallConfig)).toEqual(generateOneRosterFileSet(smallConfig));
  });

  it("generates a valid bulk roster graph", () => {
    const dataset = generateOneRosterFileSet(smallConfig);
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("generates a valid delta roster graph", () => {
    const dataset = generateOneRosterFileSet({ ...smallConfig, mode: "delta" });
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("treats named districts and schools as minimum generated entities", () => {
    const dataset = generateOneRosterFileSet({
      seed: 77,
      districtNames: ["Anderson School District Five", "Greenville County Schools"],
      schoolNames: ["T.L. Hanna High School", "Westside High School"],
      counts: {
        districts: 1,
        schoolsPerDistrict: 1,
        studentsPerSchool: 1,
        teachersPerSchool: 1,
        adminsPerSchool: 0,
        parentsPerStudent: 0,
        coursesPerSchool: 1,
        classesPerSchool: 1
      }
    });

    expect(
      dataset.files["orgs.csv"]!.rows.filter((org) => org.type === "district").map((org) => org.name)
    ).toEqual(["Anderson School District Five", "Greenville County Schools"]);
    expect(
      dataset.files["orgs.csv"]!.rows.filter((org) => org.type === "school").map((org) => org.name)
    ).toEqual(["T.L. Hanna High School", "Westside High School"]);
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("fills the difference when counts request more entities than named lists", () => {
    const dataset = generateOneRosterFileSet({
      seed: 78,
      districtNames: ["Anderson School District Five"],
      schoolNames: ["T.L. Hanna High School"],
      counts: {
        districts: 2,
        schoolsPerDistrict: 2,
        studentsPerSchool: 1,
        teachersPerSchool: 1,
        adminsPerSchool: 0,
        parentsPerStudent: 0,
        coursesPerSchool: 1,
        classesPerSchool: 1
      }
    });

    expect(dataset.files["orgs.csv"]!.rows.filter((org) => org.type === "district")).toHaveLength(2);
    expect(dataset.files["orgs.csv"]!.rows.filter((org) => org.type === "school")).toHaveLength(4);
    expect(dataset.files["orgs.csv"]!.rows.map((org) => org.name)).toContain("Anderson School District Five");
    expect(dataset.files["orgs.csv"]!.rows.map((org) => org.name)).toContain("T.L. Hanna High School");
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("supports per-school defaults for counts and district assignment", () => {
    const dataset = generateOneRosterFileSet({
      seed: 79,
      counts: {
        districts: 0,
        schoolsPerDistrict: 0,
        studentsPerSchool: 1,
        teachersPerSchool: 1,
        adminsPerSchool: 0,
        parentsPerStudent: 0,
        coursesPerSchool: 1,
        classesPerSchool: 1
      },
      schoolDefaults: [
        {
          name: "T.L. Hanna High School",
          districtName: "Anderson School District Five",
          counts: {
            studentsPerSchool: 3,
            teachersPerSchool: 2,
            adminsPerSchool: 1,
            parentsPerStudent: 2,
            coursesPerSchool: 2,
            classesPerSchool: 2
          }
        }
      ]
    });

    const district = dataset.files["orgs.csv"]!.rows.find(
      (org) => org.name === "Anderson School District Five"
    );
    const school = dataset.files["orgs.csv"]!.rows.find((org) => org.name === "T.L. Hanna High School");

    expect(district?.type).toBe("district");
    expect(school?.type).toBe("school");
    expect(school?.parentSourcedId).toBe(district?.sourcedId);
    expect(dataset.files["roles.csv"]!.rows.filter((row) => row.role === "student")).toHaveLength(3);
    expect(dataset.files["roles.csv"]!.rows.filter((row) => row.role === "teacher")).toHaveLength(2);
    expect(dataset.files["roles.csv"]!.rows.filter((row) => row.role === "siteAdministrator")).toHaveLength(
      1
    );
    expect(dataset.files["roles.csv"]!.rows.filter((row) => row.role === "parent")).toHaveLength(6);
    expect(dataset.files["courses.csv"]!.rows).toHaveLength(2);
    expect(dataset.files["classes.csv"]!.rows).toHaveLength(2);
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("supports fixed district and school sourcedIds", () => {
    const dataset = generateOneRosterFileSet({
      seed: 81,
      districtDefaults: [
        {
          name: "Greenville County School District",
          sourcedId: "greenville-csd"
        }
      ],
      schoolDefaults: [
        {
          name: "J.L. Mann High School",
          sourcedId: "jl-mann-high"
        },
        {
          name: "Eastside High School",
          sourcedId: "eastside-high"
        }
      ],
      counts: {
        districts: 1,
        schoolsPerDistrict: 1,
        studentsPerSchool: 1,
        teachersPerSchool: 1,
        adminsPerSchool: 0,
        parentsPerStudent: 0,
        coursesPerSchool: 1,
        classesPerSchool: 1
      }
    });

    const district = dataset.files["orgs.csv"]!.rows.find(
      (org) => org.name === "Greenville County School District"
    );
    const mann = dataset.files["orgs.csv"]!.rows.find((org) => org.name === "J.L. Mann High School");
    const eastside = dataset.files["orgs.csv"]!.rows.find((org) => org.name === "Eastside High School");

    expect(district?.sourcedId).toBe("greenville-csd");
    expect(mann?.sourcedId).toBe("jl-mann-high");
    expect(mann?.parentSourcedId).toBe("greenville-csd");
    expect(eastside?.sourcedId).toBe("eastside-high");
    expect(eastside?.parentSourcedId).toBe("greenville-csd");
    expect(dataset.files["users.csv"]!.rows.some((user) => user.primaryOrgSourcedId === "jl-mann-high")).toBe(
      true
    );
    expect(dataset.files["roles.csv"]!.rows.some((role) => role.orgSourcedId === "eastside-high")).toBe(true);
    expect(dataset.files["courses.csv"]!.rows.some((course) => course.orgSourcedId === "jl-mann-high")).toBe(
      true
    );
    expect(
      dataset.files["classes.csv"]!.rows.some((classRow) => classRow.schoolSourcedId === "eastside-high")
    ).toBe(true);
    expect(
      dataset.files["enrollments.csv"]!.rows.some(
        (enrollment) => enrollment.schoolSourcedId === "jl-mann-high"
      )
    ).toBe(true);
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });

  it("uses school default domains for generated school users", () => {
    const dataset = generateOneRosterFileSet({
      seed: 80,
      counts: {
        districts: 0,
        schoolsPerDistrict: 0,
        studentsPerSchool: 2,
        teachersPerSchool: 1,
        adminsPerSchool: 1,
        parentsPerStudent: 1,
        coursesPerSchool: 1,
        classesPerSchool: 1
      },
      schoolDefaults: [
        {
          name: "T.L. Hanna High School",
          districtName: "Anderson School District Five",
          domain: "students.anderson5.net"
        }
      ]
    });

    expect(dataset.files["users.csv"]!.rows).toHaveLength(6);
    expect(
      dataset.files["users.csv"]!.rows.every((user) => user.email?.endsWith("@students.anderson5.net"))
    ).toBe(true);
    expect(binding.validate(dataset).diagnostics).toEqual([]);
  });
});

const settings = {
  seed: 77,
  counts: {
    schoolsPerDistrict: 1,
    studentsPerSchool: 1,
    teachersPerSchool: 1,
    adminsPerSchool: 1,
    parentsPerStudent: 1,
    coursesPerSchool: 1,
    classesPerSchool: 1
  },
  districtDefaults: [{ name: "Lake District", sourcedId: "00123" }],
  schoolDefaults: [
    { name: "North", sourcedId: "north", subjectsPerCourse: [["Math", "Science"]], sectionsPerCourse: [2] },
    { name: "South", sourcedId: "south", domain: "south.example.edu", gradeBands: ["07"] }
  ],
  idPrefixes: { student: "pupil" },
  systemName: "Test SIS",
  systemCode: "001"
};

it("reproduces a named district with stable identities through a bulk ZIP", () => {
  const roster = generateOneRosterFileSet(settings);
  expect(roster).toEqual(generateOneRosterFileSet(settings));
  expect(binding.validate(roster).diagnostics).toEqual([]);
  const zip = binding.write(roster, "zip");
  if (!zip.valid) throw new Error(JSON.stringify(zip.diagnostics));
  const result = binding.parse(zip.data);
  if (!result.valid) throw new Error(JSON.stringify(result.diagnostics));
  const { files, manifest } = result.data;
  expect(manifest).toMatchObject({
    "source.systemName": "Test SIS",
    "source.systemCode": "001",
    "file.users": "bulk",
    "file.roles": "bulk"
  });
  expect(files["orgs.csv"]?.rows).toMatchObject([
    { name: "Lake District", sourcedId: "00123" },
    { name: "North", sourcedId: "north", parentSourcedId: "00123" },
    { name: "South", sourcedId: "south", parentSourcedId: "00123" }
  ]);
  expect(files["users.csv"]?.rows.find((row) => row.sourcedId === "pupil-2")).toMatchObject({
    primaryOrgSourcedId: "south",
    grades: ["07"],
    enabledUser: true,
    email: expect.stringMatching(/@south\.example\.edu$/)
  });
  expect(files["roles.csv"]?.rows.find((row) => row.userSourcedId === "pupil-2")).toMatchObject({
    role: "student",
    roleType: "primary",
    orgSourcedId: "south"
  });
  expect(files["classes.csv"]?.rows).toMatchObject([
    { courseSourcedId: "course-1-1", subjects: ["Math", "Science"] },
    { courseSourcedId: "course-1-1", subjects: ["Math", "Science"] },
    { courseSourcedId: "course-2-1", grades: ["07"] }
  ]);
  expect(files["enrollments.csv"]?.rows).toContainEqual(
    expect.objectContaining({
      classSourcedId: "class-2-1",
      userSourcedId: "teacher-2",
      primary: true
    })
  );
});

it("selects a standalone Delta with the same identities as the complete roster", () => {
  const full = generateOneRosterFileSet({ ...settings, mode: "delta" });
  const partial = generateOneRosterFileSet({
    ...settings,
    mode: "delta",
    files: ["users", "enrollments.csv"]
  });
  expect(partial.files).toEqual({
    "users.csv": full.files["users.csv"],
    "enrollments.csv": full.files["enrollments.csv"]
  });
  expect(partial.files["users.csv"]?.rows[0]).toMatchObject({
    sourcedId: "parent-1",
    status: "active",
    dateLastModified: "2026-01-01T00:00:00.000Z"
  });
  expect(binding.validate(partial)).toMatchObject({ valid: true, referenceCheck: "standalone" });
  const csv = binding.write(partial);
  if (!csv.valid) throw new Error(JSON.stringify(csv.diagnostics));
  const parsed = binding.parse(csv.data);
  if (!parsed.valid) throw new Error(JSON.stringify(parsed.diagnostics));
  expect(parsed.data.manifest).toMatchObject({
    "file.users": "delta",
    "file.enrollments": "delta",
    "file.classes": "absent",
    "file.orgs": "absent"
  });
});

it("rejects unknown selectors instead of silently producing an empty Delta", () => {
  expect(() => generateOneRosterFileSet({ ...settings, files: ["enrolments" as never] })).toThrow(
    "Unsupported OneRoster generated file"
  );
});

it("omits files with no records for an empty school", () => {
  const roster = generateOneRosterFileSet({
    counts: {
      schoolsPerDistrict: 1,
      studentsPerSchool: 0,
      teachersPerSchool: 0,
      adminsPerSchool: 0,
      coursesPerSchool: 0,
      classesPerSchool: 0
    }
  });
  expect(binding.validate(roster).diagnostics).toEqual([]);
  expect(Object.keys(roster.files).sort()).toEqual(["academicSessions.csv", "orgs.csv"]);
});
