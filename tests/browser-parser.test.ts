import { describe, expect, it } from "vitest";
import { parseOneRosterCsv, parseOneRosterZip } from "../src/browser-parser.js";
import { generateOneRosterDataset } from "../src/generator.js";
import { createOneRosterZip } from "../src/writer.js";

describe("browser parser", () => {
  it("parses a OneRoster ZIP from a Blob-like input", async () => {
    const zipBytes = createOneRosterZip(generateOneRosterDataset({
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
    })).toBuffer();

    const blobLike = {
      async arrayBuffer() {
        return zipBytes.buffer.slice(
          zipBytes.byteOffset,
          zipBytes.byteOffset + zipBytes.byteLength
        );
      }
    };

    const result = await parseOneRosterCsv(blobLike);
    expect(result.valid).toBe(true);
    if (!result.valid) {
      throw new Error("Expected valid browser parse result");
    }
    expect(result.dataset.users).toHaveLength(2);
  });

  it("parses a OneRoster ZIP from Uint8Array bytes", async () => {
    const zipBytes = createOneRosterZip(generateOneRosterDataset({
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
    })).toBuffer();

    const result = await parseOneRosterZip(new Uint8Array(zipBytes));
    expect(result.valid).toBe(true);
  });
});
