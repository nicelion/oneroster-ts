# OneRoster CLI

Generate and validate OneRoster 1.2 CSV exports with the `oneroster` command.

## Install

```bash
pnpm add -D @nicelion/oneroster-cli
```

In a repository checkout, run `pnpm build` at the root and use `node packages/oneroster-cli/dist/cli.js` in place of `pnpm exec oneroster` in the examples below.

## Generate A OneRoster ZIP

Generate a bulk ZIP of reproducible synthetic Rostering records with the default generator settings.

```bash
pnpm exec oneroster generate --out ./oneroster.zip
```

Validate the generated ZIP:

```bash
pnpm exec oneroster validate ./oneroster.zip
```

Expected output:

```text
OneRoster dataset is valid
```

## Generator Flags

Common generator options can be passed directly as CLI flags:

```bash
pnpm exec oneroster generate \
  --out ./small-oneroster.zip \
  --seed 123 \
  --mode bulk \
  --districts 1 \
  --schools-per-district 1 \
  --students-per-school 25 \
  --teachers-per-school 4 \
  --admins-per-school 1 \
  --parents-per-student 2 \
  --courses-per-school 6 \
  --classes-per-school 8
```

Available flags:

| Flag | Default | Description |
| --- | ---: | --- |
| `--out` | required | Output ZIP path. |
| `--config` | none | Path to a JSON generator config file. |
| `--mode` | `bulk` | OneRoster export mode: `bulk` or `delta`. |
| `--files` | all rostering files | Comma-separated data files to generate, such as `users,enrollments`. |
| `--seed` | `42` | Faker seed for deterministic generated data. |
| `--districts` | `1` | Number of districts to generate. |
| `--schools-per-district` | `2` | Number of schools in each district. |
| `--students-per-school` | `100` | Number of students in each school. |
| `--teachers-per-school` | `10` | Number of teachers in each school. |
| `--admins-per-school` | `2` | Number of administrators in each school. |
| `--parents-per-student` | `2` | Number of parent users linked to each student. |
| `--courses-per-school` | `6` | Number of courses in each school. |
| `--classes-per-school` | `12` | Number of classes in each school. |

Flags override the corresponding global config values. The CLI creates missing output directories when writing a valid ZIP.

## Generator Config File

Use `--config` when you want repeatable named districts, schools, course names, grade bands, academic session dates, or ID prefixes.

Use a single district recipe or an object with a `districts` array of recipes. Each district has an exact `schools` list or a `schoolCount` for unnamed schools. Count flags override district defaults. Explicit school settings win. Use `--districts` to repeat a recipe without fixed IDs, or supply explicit recipes for distinct districts.

Save this example as `district.json` and run `pnpm exec oneroster generate --config district.json --out cedar.zip`.

```json
{
  "seed": 401,
  "district": { "name": "Cedar Schools", "sourcedId": "001" },
  "defaults": {
    "emails": { "student": "{role}.{sourcedId}@{domain}" },
    "counts": { "students": 1, "teachers": 1, "admins": 0, "parentsPerStudent": 0, "courses": 1, "classes": 2 }
  },
  "schools": [
    { "name": "Cedar North", "sourcedId": "002" },
    { "name": "Cedar South", "sourcedId": "003", "counts": { "students": 2 } }
  ]
}
```

Migrate older configurations by moving counts into `defaults.counts` and removing the `PerSchool` suffix. Replace district and school name arrays with the objects above. Move output settings to `--mode` and `--files`. Unknown settings fail before writing.

## Bulk And Delta Modes

Bulk mode is the default:

```bash
pnpm exec oneroster generate --mode bulk --out ./bulk.zip
```

Bulk generated rows leave `status` and `dateLastModified` blank.

Delta mode includes active statuses and timestamps:

```bash
pnpm exec oneroster generate --mode delta --out ./delta.zip
```

## Partial Delta Files

SIS delta exports often contain only the records that changed. For example, a package might include new users and enrollments while referencing existing schools and classes that are not included in the ZIP.

Use `--files` to generate exactly the data CSV files you want:

```bash
pnpm exec oneroster generate \
  --mode delta \
  --files users,enrollments \
  --out ./new-users-and-enrollments.zip
```

Each selector accepts the filename with or without the `.csv` extension.

- `academicSessions` or `academicSessions.csv`
- `orgs` or `orgs.csv`
- `courses` or `courses.csv`
- `classes` or `classes.csv`
- `users` or `users.csv`
- `roles` or `roles.csv`
- `enrollments` or `enrollments.csv`

The CLI validates a standalone file set without a Receiver snapshot. Delta rows can reference records held by the receiver. The CLI warns about unresolved references because it cannot verify those records. Bulk references must resolve within the supplied file set, even with `--files`.

## Validate A ZIP Or Directory

Validate a ZIP:

```bash
pnpm exec oneroster validate ./oneroster.zip
```

Validate an extracted directory of CSV files:

```bash
pnpm exec oneroster validate ./oneroster-csv-directory
```

Both commands use the same OneRoster 1.2 CSV contract as `createOneRoster({ version: "1.2" })`. Diagnostics go to standard error with the severity, code, filename, and available record and field details. For example, a partial Delta export can produce this warning.

```text
warning [unresolved_reference] users.csv:record 2:primaryOrgSourcedId: External reference to orgs.csv.
```

Warnings allow the command to succeed with exit code `0`. Errors return `1`. Generation validates the file set before writing the ZIP.

Validation checks include

- CSV headers and required fields
- OneRoster enum values
- sourcedId formatting
- bulk and delta status rules
- manifest consistency
- cross-file references between orgs, users, courses, classes, roles, enrollments, and academic sessions

## Replay a roster simulation

Download a simulation from **Roster changes** in the web harness or serialize a generator `Simulation`. Run the following command in CI.

```sh
oneroster replay simulation.json --out final.zip
```

The command prints one JSON object to stdout. Check `valid` and `diagnostics` for execution failures, then `passed` and `mismatches` for unmet assertions. Both kinds of failure exit with status 1. A valid run lists per-step summaries and resolved operations, plus the final revision ID. Omit `--out` for checks alone. The CLI writes the final bulk ZIP only after a passing run. Keep the harness archive for exact retries and check observed receiver results there.
