import { mkdtemp, readFile } from "node:fs/promises";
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
