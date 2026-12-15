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

## Usernames and email addresses

Set `defaults.emails` and `defaults.usernames` by primary role (`student`, `parent`, `teacher`, or `admin` for `siteAdministrator`). Each school inherits those maps by role and can set its own `domain` (default `example.edu`). The CLI accepts the same JSON through `generate --config`. See [the two-school example](examples/two-schools.json).

```ts
import { generateFileSet, previewEmail } from "@nicelion/oneroster-generator";

const template = "{firstName}.{lastName}@{domain}";
const preview = previewEmail({
  template, firstName: "Éva", lastName: "de León", domain: "East.test",
  existing: ["eva.de-leon@east.test"]
});
if (preview.valid) console.log(preview.data); // eva.de-leon2@east.test

const result = generateFileSet({
  defaults: { emails: { student: template }, usernames: { student: "{role}.{sourcedId}" } },
  schools: [{ domain: "east.test" }, { domain: "west.test" }]
});
```

Both `previewEmail` and `previewUsername` accept `firstName`, `lastName`, `districtAbbreviation`, `schoolAbbreviation`, `role`, `sourcedId`, and `domain`. Tokens are lowercased, stripped of combining accents and normalized with hyphens for spaces. Literal template text keeps its case. Unknown tokens produce `unknown_template_variable` and known tokens without values produce `missing_template_variable`. The default username is `{firstName}.{lastName}.{sourcedId}` and the default email adds `@{domain}`.

Set `collisionPolicy` in defaults, a school, or a preview. The default `suffix` checks case-insensitive duplicates in generation order across the file set, separately for usernames and emails. Suffixes start at 2 and precede the email domain. Use `reject` to fail or `allow` to keep duplicates. A preview can supply an exact `override` and a list of `existing` values. A conflicting override fails unless duplicates are allowed.
