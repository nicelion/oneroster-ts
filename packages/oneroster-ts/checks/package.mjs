import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as esm from "@nicelion/oneroster-ts";

const browser = process.execArgv.includes("--conditions=browser");
const entries = browser ? [esm] : [esm, createRequire(import.meta.url)("@nicelion/oneroster-ts")];
for (const entry of entries) {
  assert.deepEqual(Object.keys(entry).sort(), ["createOneRoster", "generateOneRosterFileSet"]);
  const api = entry.createOneRoster({ version: "1.2" });
  const zip = api.write(entry.generateOneRosterFileSet({ files: ["orgs"] }), "zip");
  assert.equal(zip.valid, true);
  const parsed = await api.parse(new Blob([zip.data]));
  assert.equal(parsed.valid, true);
  assert.equal(parsed.data.files["orgs.csv"].rows.length, 3);
}
