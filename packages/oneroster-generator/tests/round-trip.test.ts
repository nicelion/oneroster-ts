import { createOneRoster } from "@nicelion/oneroster-ts";
import { describe, expect, it } from "vitest";
import { generateOneRosterFileSet, type OneRosterGeneratorConfig } from "../src/index.js";

const binding = createOneRoster({ version: "1.2" });
const scenarios: { name: string; config: OneRosterGeneratorConfig }[] = [
  { name: "default roster", config: {} },
  { name: "alternate seed", config: { seed: 123 } },
  {
    name: "custom IDs and quoted organization names",
    config: {
      seed: 77,
      districtDefaults: [{ name: "Lake District", sourcedId: "00123" }],
      schoolDefaults: [{ name: 'North, "Lakeside" Campus', sourcedId: "north-01" }],
      idPrefixes: { student: "pupil", teacher: "staff" },
      counts: { schoolsPerDistrict: 1 }
    }
  },
  {
    name: "empty school",
    config: {
      counts: {
        schoolsPerDistrict: 1,
        studentsPerSchool: 0,
        teachersPerSchool: 0,
        adminsPerSchool: 0,
        coursesPerSchool: 0,
        classesPerSchool: 0
      }
    }
  },
  {
    name: "two districts with different school sizes",
    config: {
      seed: 19,
      counts: { districts: 2, schoolsPerDistrict: 1, studentsPerSchool: 3 },
      schoolDefaults: [
        { name: "East School", districtName: "East District" },
        { name: "West School", districtName: "West District", counts: { studentsPerSchool: 5 } }
      ]
    }
  }
];

describe.each(["bulk", "delta"] as const)("%s roster", (mode) => {
  describe.each(["csv", "zip"] as const)("%s output", (format) => {
    it.each(scenarios)("round-trips $name", ({ config }) => {
      const roster = generateOneRosterFileSet({ ...config, mode });
      expect(binding.validate(roster)).toMatchObject({ valid: true, diagnostics: [] });

      const written = format === "zip" ? binding.write(roster, "zip") : binding.write(roster);
      if (!written.valid) throw new Error(JSON.stringify(written.diagnostics));
      expect(written.diagnostics).toEqual([]);

      const parsed = binding.parse(written.data);
      if (!parsed.valid) throw new Error(JSON.stringify(parsed.diagnostics));
      expect(parsed.diagnostics).toEqual([]);
      expect(parsed.data.files).toEqual(roster.files);
    });
  });
});
