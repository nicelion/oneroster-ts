import { describe, expect, it } from "vitest";
import { generateOneRosterDataset } from "../src/generator.js";
import { validateOneRosterDataset } from "../src/validation.js";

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

describe("generateOneRosterDataset", () => {
  it("generates deterministic datasets", () => {
    expect(generateOneRosterDataset(smallConfig)).toEqual(generateOneRosterDataset(smallConfig));
  });

  it("generates a valid bulk roster graph", () => {
    const dataset = generateOneRosterDataset(smallConfig);
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("generates a valid delta roster graph", () => {
    const dataset = generateOneRosterDataset({ ...smallConfig, mode: "delta" });
    expect(validateOneRosterDataset(dataset, { mode: "delta" }).errors).toEqual([]);
  });

  it("treats named districts and schools as minimum generated entities", () => {
    const dataset = generateOneRosterDataset({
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

    expect(dataset.orgs.filter((org) => org.type === "district").map((org) => org.name)).toEqual([
      "Anderson School District Five",
      "Greenville County Schools"
    ]);
    expect(dataset.orgs.filter((org) => org.type === "school").map((org) => org.name)).toEqual([
      "T.L. Hanna High School",
      "Westside High School"
    ]);
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("fills the difference when counts request more entities than named lists", () => {
    const dataset = generateOneRosterDataset({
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

    expect(dataset.orgs.filter((org) => org.type === "district")).toHaveLength(2);
    expect(dataset.orgs.filter((org) => org.type === "school")).toHaveLength(4);
    expect(dataset.orgs.map((org) => org.name)).toContain("Anderson School District Five");
    expect(dataset.orgs.map((org) => org.name)).toContain("T.L. Hanna High School");
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("supports per-school defaults for counts and district assignment", () => {
    const dataset = generateOneRosterDataset({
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

    const district = dataset.orgs.find((org) => org.name === "Anderson School District Five");
    const school = dataset.orgs.find((org) => org.name === "T.L. Hanna High School");

    expect(district?.type).toBe("district");
    expect(school?.type).toBe("school");
    expect(school?.parentSourcedId).toBe(district?.sourcedId);
    expect(dataset.users.filter((user) => user.role === "student")).toHaveLength(3);
    expect(dataset.users.filter((user) => user.role === "teacher")).toHaveLength(2);
    expect(dataset.users.filter((user) => user.role === "administrator")).toHaveLength(1);
    expect(dataset.users.filter((user) => user.role === "parent")).toHaveLength(6);
    expect(dataset.courses).toHaveLength(2);
    expect(dataset.classes).toHaveLength(2);
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("uses school default domains for generated school users", () => {
    const dataset = generateOneRosterDataset({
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

    expect(dataset.users).toHaveLength(6);
    expect(dataset.users.every((user) => user.email.endsWith("@students.anderson5.net"))).toBe(true);
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("can generate selected files for partial delta payloads", () => {
    const dataset = generateOneRosterDataset({
      mode: "delta",
      files: ["users", "enrollments"],
      counts: {
        districts: 1,
        schoolsPerDistrict: 1,
        studentsPerSchool: 2,
        teachersPerSchool: 1,
        adminsPerSchool: 0,
        parentsPerStudent: 0,
        coursesPerSchool: 1,
        classesPerSchool: 1
      }
    });

    expect(dataset.users.length).toBeGreaterThan(0);
    expect(dataset.enrollments.length).toBeGreaterThan(0);
    expect(dataset.orgs).toEqual([]);
    expect(dataset.classes).toEqual([]);
    expect(dataset.manifest).toEqual(
      expect.arrayContaining([
        { propertyName: "file.users", value: "delta" },
        { propertyName: "file.enrollments", value: "delta" },
        { propertyName: "file.orgs", value: "absent" },
        { propertyName: "file.classes", value: "absent" }
      ])
    );
    expect(validateOneRosterDataset(dataset).errors).toEqual([]);
  });

  it("rejects unsupported selected files", () => {
    expect(() =>
      generateOneRosterDataset({
        files: ["enrolments" as never]
      })
    ).toThrow("Unsupported OneRoster generated file");
  });
});
