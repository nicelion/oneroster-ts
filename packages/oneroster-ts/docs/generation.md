---
slug: /library/generation
sidebar_position: 7
---

# Generate a synthetic roster

`generateOneRosterFileSet` returns an `AuthoredFileSet` you can inspect, validate, or write. By default it creates seven Rostering files covering organizations, academic sessions, users, roles, courses, classes, and enrollments. You can [add other files](./files.md) yourself.

## Create a small two-school district

Use a fixed seed and explicit IDs for the organizations your test will look up. This example creates four students at East and two at West. Both schools share the same teacher and course counts.

```ts
import {
  createOneRoster,
  generateOneRosterFileSet,
  type OneRosterGeneratorConfig
} from "@nicelion/oneroster-ts";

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
import { createOneRoster, generateOneRosterFileSet } from "@nicelion/oneroster-ts";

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

Generated deltas include **every generated row in the selected files**, marked `active` with the fixed timestamp `2026-01-01T00:00:00.000Z`. To model a real change, save the baseline and [author only the changed rows](./deltas.md) with their original IDs and actual modification times. Changing counts and regenerating can shift ordinal IDs.
