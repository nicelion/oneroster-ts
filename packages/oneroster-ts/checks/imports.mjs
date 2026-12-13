import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { createOneRoster } from "@nicelion/oneroster-ts";

// Expected differences from the 2023 suite are explained in docs/csv-conformance.md.
const rejectedValid = new Set("VRb155 VRd155 VCb101 VCd101 VOb006 VOb007 VOb120 VOd120 VOb124 VOd124".split(" "));
const acceptedInvalid = new Set(
  "ICd306 ICd312 ICd318 ICd309 ICd314 IOb212 IOd212 IOb213 IOd213 IOb231 IOd231 IOb243 IOd243".split(" "),
);
const external = new Set([
  ..."IRd210 IRd211 IRd212 IRd217 IRd218 IRd234 IRd235 IRd236 IRd245 IRd246 IRd250 IRd253 IRd254 IRd259 IRd262".split(
    " ",
  ),
  ..."ICd301 ICd310 ICd311 ICd315 ICd316 ICd321 ICd322 ICd323 ICd324".split(" "),
  ..."IOd208 IOd209 IOd210 IOd211 IOd216 IOd217 IOd228 IOd229 IOd230 IOd234 IOd235 IOd238 IOd239 IOd246".split(
    " ",
  ),
]);
const root = process.argv[2];
assert.ok(root, "Pass the extracted directory containing ValidFileSet and InvalidFileSet");
const api = createOneRoster({ version: "1.2" });
const empty = createOneRoster({ version: "1.2", receiverSnapshot: { files: {} } });
const seen = new Set();
const failures = [];
for (const group of ["ValidFileSet", "InvalidFileSet"]) {
  const valid = group === "ValidFileSet";
  for (const area of ["Rostering", "Resources", "Outcomes"]) {
    const dir = join(root, group, area);
    const files = readdirSync(dir).filter((f) => f.endsWith(".zip"));
    let accepted = 0;
    for (const file of files) {
      const id = file.slice(0, -4);
      seen.add(id);
      const path = join(dir, file);
      const result = api.parse(path);
      const expected = valid ? !rejectedValid.has(id) : acceptedInvalid.has(id) || external.has(id);
      if (result.valid !== expected) failures.push([id, "standalone", result.diagnostics]);
      if (!valid) {
        const checked = empty.parse(path);
        if (
          checked.valid !== acceptedInvalid.has(id) ||
          (external.has(id) && !checked.diagnostics.some((d) => d.code === "missing_reference"))
        )
          failures.push([id, "receiver", checked.diagnostics]);
      }
      if (result.valid) {
        accepted++;
        const output = api.write(result.data);
        if (!output.valid || !api.parse(output.data).valid) failures.push([id, "round trip"]);
      }
    }
    console.log(group, area, accepted, "accepted of", files.length);
  }
}
assert.equal(seen.size, 1347);
for (const id of [...acceptedInvalid, ...rejectedValid, ...external]) assert.ok(seen.has(id), id);
assert.deepEqual(failures, []);
