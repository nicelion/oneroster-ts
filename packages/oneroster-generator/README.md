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

## Deterministic sourced IDs

Pass [the identity example](examples/identity.json) to `generateFileSet` or run
`oneroster generate --config examples/identity.json --out ids.zip`. The web profile exposes the same formats under sourcedId formats.

Set `idFormats` for district, school, schoolYear, term, student, parent, teacher, admin, role, course, class or enrollment. A school's `idFormats` overrides individual keys for its own records. An omitted key keeps the prefixed default (for example `student-1`). Use either `idPrefixes` or `idFormats` for a given district key.

- `{"kind":"sequence","start":7,"prefix":"T","padding":4}` produces `T0007`. The prefix defaults to empty. Start defaults to 1. Padding is a minimum width up to 128. Set an inclusive `end` to bound a range. Exhaustion returns `id_exhausted`.
- `{"kind":"template","template":"{districtAbbreviation}-{schoolAbbreviation}-{year}-{sequence}"}` produces `LD-N-2026-1` in the example. Templates take the same numeric options, require `{sequence}` and preserve literal text. Supply abbreviations for tokens you use. Unknown tokens fail configuration and unavailable values return `missing_id_variable`.
- `{"kind":"uuid"}` derives a UUIDv8 from the first 16 bytes of SHA-256 over UTF-8 compact JSON `["oneroster-id-v1",42,"student",1]` (version tag, seed, kind, one-based candidate). Set the version nibble to 8 and the variant bits to 10 binary. The first student for seed 42 is `391aee9f-3100-8374-90d9-6102e4c41f36`. Seed 7 gives `8459ddf3-d60c-831b-b2f2-a0ac7810b243`.

Fixed district and school `sourcedId` strings reserve their values first. Duplicates fail with `conflicting_input`. Generated candidates skip reserved values within their CSV file across all districts before file selection. All user roles share one space. The generator allocates each student before their parents even though the parent rows appear first. Repeating a request starts with independent reservations.
