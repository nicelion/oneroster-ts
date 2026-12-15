import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateFileSet } from "@nicelion/oneroster-generator";
import { createOneRoster } from "@nicelion/oneroster-ts";
import { expect, it } from "vitest";
import { runCli } from "../src/cli.js";

it("publishes the same two-school records as the API's loose CSV files", async () => {
  const config = fileURLToPath(new URL("../../oneroster-generator/examples/two-schools.json", import.meta.url));
  const zip = join(await mkdtemp(join(tmpdir(), "oneroster-cli-")), "out.zip");
  expect(await runCli(["generate", "--config", config, "--out", zip])).toBe(0);
  const api = generateFileSet(JSON.parse(await readFile(config, "utf8")));
  if (!api.valid) throw Error(JSON.stringify(api.diagnostics));
  const binding = createOneRoster({ version: "1.2" });
  const loose = binding.write(api.data);
  if (!loose.valid) throw Error(JSON.stringify(loose.diagnostics));
  expect(binding.parse(zip)).toEqual(binding.parse(loose.data));
});

it("preserves the mixed identity recipe in a ZIP", async () => {
  const config = fileURLToPath(new URL("../../oneroster-generator/examples/identity.json", import.meta.url));
  const zip = join(await mkdtemp(join(tmpdir(), "oneroster-cli-")), "ids.zip");
  expect(await runCli(["generate", "--config", config, "--out", zip])).toBe(0);
  const parsed = createOneRoster({ version: "1.2" }).parse(zip);
  if (!parsed.valid) throw Error(JSON.stringify(parsed.diagnostics));
  expect(parsed.data.files["users.csv"]?.rows.map(row => row.sourcedId)).toEqual([
    "391aee9f-3100-8374-90d9-6102e4c41f36", "T0007"
  ]);
  expect(parsed.data.files["classes.csv"]?.rows[0]).toMatchObject({ schoolSourcedId: "002", sourcedId: "LD-N-2026-1" });
});

it("rejects ambiguous class terms before writing and accepts explicit selections", async () => {
  const dir = await mkdtemp(join(tmpdir(), "oneroster-calendar-"));
  const path = join(dir, "calendar.json");
  const zip = join(dir, "out.zip");
  const args = ["generate", "--config", path, "--out", zip];
  const calendar = { terms: [
    { title: "Fall", startDate: "2025-08-01", endDate: "2025-12-20" },
    { title: "Spring", startDate: "2026-01-09", endDate: "2026-06-30" }
  ] };
  await writeFile(path, JSON.stringify({ calendar }));
  expect(await runCli(args)).toBe(1);
  await expect(readFile(zip)).rejects.toMatchObject({ code: "ENOENT" });
  await writeFile(path, JSON.stringify({ calendar, defaults: { terms: ["Spring"] } }));
  expect(await runCli(args)).toBe(0);
  const parsed = createOneRoster({ version: "1.2" }).parse(zip);
  if (!parsed.valid) throw Error(JSON.stringify(parsed.diagnostics));
  const files = parsed.data.files;
  const spring = files["academicSessions.csv"]!.rows.find(row => row.title === "Spring")!;
  expect(files["classes.csv"]!.rows[0]!.termSourcedIds).toEqual([spring.sourcedId]);
});
