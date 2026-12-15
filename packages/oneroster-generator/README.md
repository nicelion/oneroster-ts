# @nicelion/oneroster-generator

Generate seeded synthetic OneRoster 1.2 Rostering records. Install the CSV library alongside the generator to validate the records or write a ZIP.

```sh
pnpm add @nicelion/oneroster-generator @nicelion/oneroster-ts
```

```ts
import { generateOneRosterFileSet, type OneRosterGeneratorConfig } from "@nicelion/oneroster-generator";
import { createOneRoster } from "@nicelion/oneroster-ts";

const settings: OneRosterGeneratorConfig = {
  seed: 42,
  schoolNames: ["East High", "West High"],
  counts: { studentsPerSchool: 20 }
};
const roster = generateOneRosterFileSet(settings);
const api = createOneRoster({ version: "1.2" });
const zip = api.write(roster, "zip");
if (!zip.valid) throw new Error(JSON.stringify(zip.diagnostics));
```

The returned `AuthoredFileSet` includes organizations, academic sessions, users, roles, courses, classes, and enrollments by default. Select files with `files`, for example `["users", "enrollments"]`. Delta mode marks all selected records active with a fixed timestamp. To simulate changes over time, save the baseline and apply changes to those records so IDs stay stable.
