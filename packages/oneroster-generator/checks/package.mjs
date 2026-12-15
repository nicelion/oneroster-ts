import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createOneRoster } from "@nicelion/oneroster-ts";
import * as esm from "@nicelion/oneroster-generator";

const api = createOneRoster({ version: "1.2" });
for (const entry of [esm, createRequire(import.meta.url)("@nicelion/oneroster-generator")]) {
  assert.equal(entry.resolveConfig({}).valid, true);
  assert.equal(entry.generateFileSet({ schoolCount: 0 }).valid, true);
  const baseline = entry.generateBaseline({ schoolCount: 0 });
  assert.equal(baseline.valid, true);
  const district = entry.createDistrict({ schoolCount: 0 });
  assert.deepEqual(district.data.current, baseline.data);
  const reopened = entry.openDistrict(JSON.parse(JSON.stringify(baseline.data)));
  assert.deepEqual(reopened.data.current, baseline.data);
  const roster = entry.generateOneRosterFileSet({ seed: 42, files: ["orgs"] });
  const zip = api.write(roster, "zip");
  assert.equal(zip.valid, true);
  const parsed = api.parse(zip.data);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.data.files["orgs.csv"].rows.length, 3);
  const fixture = entry.createInvalidExport(zip.data, [
    { kind: "duplicateId", file: "orgs.csv", sourcedId: parsed.data.files["orgs.csv"].rows[0].sourcedId }
  ]);
  assert.equal(fixture.valid, true);
  assert.equal(api.parse(fixture.data.artifact).valid, false);
}
