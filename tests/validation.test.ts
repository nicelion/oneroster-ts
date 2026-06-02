import { describe, expect, it } from "vitest";
import { generateOneRosterDataset } from "../src/generator.js";
import { validateOneRosterDataset } from "../src/validation.js";

describe("validateOneRosterDataset", () => {
  it("reports missing cross-file references", () => {
    const dataset = generateOneRosterDataset({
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
    dataset.classes[0] = {
      ...dataset.classes[0]!,
      courseSourcedId: "missing-course" as never
    };

    const result = validateOneRosterDataset(dataset);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          file: "classes.csv",
          field: "courseSourcedId",
          code: "missing_reference"
        })
      ])
    );
  });
});
