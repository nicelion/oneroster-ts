---
slug: /generator
sidebar_label: Roster generator
sidebar_position: 1
---

# Generate a synthetic roster

Use `@nicelion/oneroster-generator` to create synthetic OneRoster 1.2 records for integration tests. [`generateOneRosterFileSet`](./api/functions/generateOneRosterFileSet.md) returns an [`AuthoredFileSet`](../../oneroster-ts/docs/api/type-aliases/AuthoredFileSet.md) you can inspect, validate, or write. By default it creates seven Rostering files covering organizations, academic sessions, users, roles, courses, classes, and enrollments. You can [add other files](../../oneroster-ts/docs/files.md) yourself.

## Generate records in memory

```sh
pnpm add -D @nicelion/oneroster-generator
```

```ts
import { generateOneRosterFileSet } from "@nicelion/oneroster-generator";

const roster = generateOneRosterFileSet({ seed: 42 });
console.log(roster.files["orgs.csv"]?.rows.map(org => org.name));
```

Browse the [generator API reference](./api/index.md) for all configuration types. To generate a ZIP from the terminal, use the [command-line tool](../../oneroster-cli/docs/index.md).

## Create a small two-school district

Install the [CSV library](../../oneroster-ts/docs/index.md) alongside the generator to validate the roster and write a ZIP.

```sh
pnpm add -D @nicelion/oneroster-ts @nicelion/oneroster-generator
```

Use a fixed seed and explicit IDs for the organizations your test will look up. This example creates four students at East and two at West. Both schools share the same teacher and course counts.

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";
import { generateOneRosterFileSet, type OneRosterGeneratorConfig } from "@nicelion/oneroster-generator";

const settings: OneRosterGeneratorConfig = {
  seed: 42,
  districtDefaults: [{ name: "Lake District", sourcedId: "001" }],
  schoolDefaults: [
    { name: "East School", sourcedId: "002", domain: "east.example" },
    { name: "West School", sourcedId: "003", counts: { studentsPerSchool: 2 } }
  ],
  counts: {
    schoolsPerDistrict: 2,
    studentsPerSchool: 4,
    teachersPerSchool: 1,
    adminsPerSchool: 0,
    parentsPerStudent: 0,
    coursesPerSchool: 1,
    classesPerSchool: 1
  },
  courseNames: ["Science"],
  gradeBands: ["09"]
};

const district = generateOneRosterFileSet(settings);
const api = createOneRoster({ version: "1.2" });
const zip = api.write(district, "zip");
if (!zip.valid) throw new Error(JSON.stringify(zip.diagnostics));
console.log(district.files["users.csv"]?.rows.length); // 8 users, including 2 teachers
```

Counts are targets. Named schools and districts establish minimums. For example, to generate just one school, set `schoolsPerDistrict: 1` and supply one school name. The default is two schools per district.

| Setting | When to use it |
| --- | --- |
| `seed` | Repeat a test with the same settings and package version. Defaults to 42. |
| `districtNames`, `schoolNames` | Supply display names and let the generator allocate IDs. |
| `districtDefaults`, `schoolDefaults` | Override IDs and assign a school to a district by `districtName`. School settings can override global counts, grades, courses, and email domain. |
| `idPrefixes` | Change generated ID prefixes, for example `{ student: "pupil" }`. |
| `schoolYear` | Set the year, school year dates, and term dates together. Use date strings such as `"2026-09-01"`. |
| `systemName`, `systemCode` | Identify your synthetic publisher in the generated manifest. |

## Test a partial delta

Generate a baseline and a second file set using identical district settings. Supply the baseline as a receiver snapshot so references to omitted classes and schools can resolve.

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";
import { generateOneRosterFileSet } from "@nicelion/oneroster-generator";

const settings = { seed: 17, counts: { studentsPerSchool: 5 } };
const baseline = generateOneRosterFileSet(settings);
const changes = generateOneRosterFileSet({
  ...settings,
  mode: "delta",
  files: ["users", "enrollments"]
});

const api = createOneRoster({ version: "1.2", receiverSnapshot: baseline });
const result = api.write(changes, "zip");
if (!result.valid) throw new Error(JSON.stringify(result.diagnostics));
console.log(result.referenceCheck); // receiver
```

Selection happens after ID allocation. You can use `"users"` or `"users.csv"`. The generator omits empty files and throws for unsupported selectors. A partial bulk selection can fail validation if you leave out referenced files.

Generated deltas include **every generated row in the selected files**, marked `active` with the fixed timestamp `2026-01-01T00:00:00.000Z`. To model a real change, save the baseline and [author only the changed rows](../../oneroster-ts/docs/deltas.md) with their original IDs and actual modification times. Changing counts and regenerating can shift ordinal IDs.

## Check a receiver's error handling

Use [`createInvalidExport`](./api/functions/createInvalidExport.md) only for tests. Start with the named CSVs or ZIP bytes returned by a successful binding write. The generator checks that exchange, changes a separate copy of its serialized cells, and parses the new artifact with the same reference policy.

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";
import { createInvalidExport } from "@nicelion/oneroster-generator";

const binding = createOneRoster({ version: "1.2" });
const zip = binding.write({
  files: {
    "orgs.csv": { mode: "bulk", rows: [
      { sourcedId: "001", type: "district", name: "Lake" },
      { sourcedId: "002", type: "school", name: "East", parentSourcedId: "001" }
    ] }
  }
}, "zip");
if (!zip.valid) throw new Error(JSON.stringify(zip.diagnostics));

const fixture = createInvalidExport(zip.data, [{
  kind: "missingReference", file: "orgs.csv", sourcedId: "002", field: "parentSourcedId"
}]);
if (!fixture.valid) throw new Error(JSON.stringify(fixture.diagnostics));
console.log(fixture.data.expected, fixture.data.observed);
console.log(binding.parse(fixture.data.artifact).valid); // false
console.log(binding.parse(zip.data).valid); // true
```

Target a row by filename and exact `sourcedId`. Choose `duplicateId` to append a duplicate or `invalidRole` to replace its role. For `missingReference`, `missingRequiredField`, and `invalidDate`, also name the field. Each request must introduce a diagnostic at the expected file, record, field, severity and code. Additional diagnostics remain visible in `observed`.

For deltas, pass `{ receiverSnapshot }` as the third argument to check references against a receiver. A missing target produces a `missing_reference` error. Standalone delta checks produce an `unresolved_reference` warning instead. An existing warning at that location cannot establish a new failure.

A successful result means fixture setup succeeded. Store `data.artifact` separately with its source revision and `data.violations` for repeat delivery. An invalid source yields `invalid_fixture_source`. Missing, conflicting or ineffective targets yield `fixture_setup_failed` without an artifact. If rechecking missed a requested diagnostic, compare `expected` and `observed` on the failed result.
