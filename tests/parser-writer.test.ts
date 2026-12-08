import { Readable } from "node:stream";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import { parseOneRosterCsv, parseOneRosterDirectory, parseOneRosterZip } from "../src/parser.js";
import { generateOneRosterDataset } from "../src/generator.js";
import { stringifyCsv } from "../src/csv.js";
import { csvFileSpecs } from "../src/files.js";
import { createOneRosterZip, writeOneRosterZip } from "../src/writer.js";

const config = {
  seed: 11,
  counts: {
    districts: 1,
    schoolsPerDistrict: 1,
    studentsPerSchool: 1,
    teachersPerSchool: 1,
    adminsPerSchool: 1,
    parentsPerStudent: 1,
    coursesPerSchool: 1,
    classesPerSchool: 1
  }
};

describe("parser and writer", () => {
  it("writes and parses a valid OneRoster ZIP", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-"));
    const zipPath = path.join(dir, "oneroster.zip");
    await writeOneRosterZip(generateOneRosterDataset(config), zipPath);

    const result = await parseOneRosterZip(zipPath);
    expect(result.valid).toBe(true);
    if (!result.valid) {
      throw new Error("Expected valid parse result");
    }
    expect(result.dataset.users.length).toBe(4);
    expect(result.dataset.users.find((user) => user.role === "student")?.agentSourcedIds).toEqual([
      "parent-1"
    ]);
    expect(result.dataset.users.find((user) => user.role === "student")?.orgSourcedIds).toEqual([
      "school-1"
    ]);
  });

  it("parses flexible OneRoster CSV inputs", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-flex-"));
    const zipPath = path.join(dir, "oneroster.zip");
    const dataset = generateOneRosterDataset(config);
    await writeOneRosterZip(dataset, zipPath);

    const zipBuffer = await readFile(zipPath);
    const zipArrayBuffer = zipBuffer.buffer.slice(
      zipBuffer.byteOffset,
      zipBuffer.byteOffset + zipBuffer.byteLength
    );
    const zipStream = Readable.from([zipBuffer]);
    const s3LikeResult = { Body: Readable.from([zipBuffer]) };

    await expect(parseOneRosterCsv(zipPath)).resolves.toMatchObject({ valid: true });
    await expect(parseOneRosterCsv(zipBuffer)).resolves.toMatchObject({ valid: true });
    await expect(parseOneRosterCsv(zipArrayBuffer)).resolves.toMatchObject({ valid: true });
    await expect(parseOneRosterCsv(zipStream)).resolves.toMatchObject({ valid: true });
    await expect(parseOneRosterCsv(s3LikeResult)).resolves.toMatchObject({ valid: true });
  });

  it("parses an extracted OneRoster directory", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-dir-"));
    const dataset = generateOneRosterDataset(config);

    await mkdir(dir, { recursive: true });
    for (const spec of csvFileSpecs) {
      await writeFile(
        path.join(dir, spec.fileName),
        stringifyCsv(spec.headers, dataset[spec.datasetKey] as Record<string, unknown>[])
      );
    }

    const result = await parseOneRosterDirectory(dir);
    expect(result.valid).toBe(true);
    if (!result.valid) {
      throw new Error("Expected valid parse result");
    }
    expect(result.dataset.classes).toHaveLength(1);
    expect(result.dataset.classes[0]?.termSourcedIds).toEqual(["term-2026-fall"]);
  });

  it("parses flexible directory path inputs", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-flex-dir-"));
    const dataset = generateOneRosterDataset(config);

    await mkdir(dir, { recursive: true });
    for (const spec of csvFileSpecs) {
      await writeFile(
        path.join(dir, spec.fileName),
        stringifyCsv(spec.headers, dataset[spec.datasetKey] as Record<string, unknown>[])
      );
    }

    await expect(parseOneRosterCsv(dir)).resolves.toMatchObject({ valid: true });
  });

  it("parses SDK byte-array body inputs", async () => {
    const bytes = createOneRosterZip(generateOneRosterDataset(config)).toBuffer();
    const body = {
      async transformToByteArray() {
        return new Uint8Array(bytes);
      }
    };

    const result = await parseOneRosterCsv(body);
    expect(result.valid).toBe(true);
  });

  it("narrows parse results by valid", async () => {
    const bytes = createOneRosterZip(generateOneRosterDataset(config)).toBuffer();
    const result = await parseOneRosterCsv(bytes);

    if (result.valid) {
      expect(result.dataset.users.length).toBeGreaterThan(0);
    } else {
      expect(result.errors.length).toBeGreaterThan(0);
      expectTypeOf(result.dataset).toEqualTypeOf<undefined>();
    }
  });

  it("encodes array fields as CSV-safe list cells", () => {
    const csv = stringifyCsv(["sourcedId", "agentSourcedIds"], [
      { sourcedId: "student-1", agentSourcedIds: ["parent-1", "parent-2"] }
    ]);

    expect(csv).toBe("sourcedId,agentSourcedIds\r\nstudent-1,\"parent-1,parent-2\"\r\n");
  });
});
