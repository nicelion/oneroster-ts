import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import AdmZip from "adm-zip";
import { describe, expect, it } from "vitest";
import { runCli } from "../src/cli.js";

describe("CLI", () => {
  it("generates and validates a ZIP", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-cli-"));
    const zipPath = path.join(dir, "sample.zip");

    await expect(
      runCli([
        "generate",
        "--out",
        zipPath,
        "--students-per-school",
        "1",
        "--teachers-per-school",
        "1",
        "--admins-per-school",
        "0",
        "--parents-per-student",
        "1",
        "--courses-per-school",
        "1",
        "--classes-per-school",
        "1",
        "--schools-per-district",
        "1"
      ])
    ).resolves.toBe(0);

    await expect(runCli(["validate", zipPath])).resolves.toBe(0);
  });

  it("generates selected partial delta files from CLI flags", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "oneroster-cli-partial-"));
    const zipPath = path.join(dir, "partial.zip");

    await expect(
      runCli([
        "generate",
        "--mode",
        "delta",
        "--files",
        "users,enrollments",
        "--out",
        zipPath,
        "--students-per-school",
        "2",
        "--teachers-per-school",
        "1",
        "--admins-per-school",
        "0",
        "--parents-per-student",
        "0",
        "--courses-per-school",
        "1",
        "--classes-per-school",
        "1",
        "--schools-per-district",
        "1"
      ])
    ).resolves.toBe(0);

    const entries = new AdmZip(zipPath).getEntries().map((entry) => entry.entryName).sort();
    expect(entries).toEqual(["enrollments.csv", "manifest.csv", "users.csv"]);
    await expect(runCli(["validate", zipPath])).resolves.toBe(0);
  });
});
