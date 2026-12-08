# OneRoster CLI

Generate and validate OneRoster 1.2 CSV exports with the `oneroster` command.

## Install

```bash
pnpm add -D @nicelion/oneroster-cli
```

In a repository checkout, run `pnpm build` at the root and use `node packages/oneroster-cli/dist/cli.js` in place of `pnpm exec oneroster` in the examples below.

## Generate A OneRoster ZIP

Generate a deterministic bulk ZIP with the default generator settings.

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

CLI count flags override values from the config file.

## Generator Config File

Use `--config` when you want repeatable named districts, schools, course names, grade bands, academic session dates, or ID prefixes.

Named districts and schools are treated as minimum requested entities. For example, if `schoolNames` contains two schools but `counts.schoolsPerDistrict` would only create one school, the generator still creates both named schools. If the counts request more schools or districts than the named lists provide, the remaining entities are generated with faker data.

Example `oneroster.config.json`:

```json
{
  "mode": "bulk",
  "seed": 2026,
  "files": ["academicSessions", "orgs", "courses", "classes", "users", "roles", "enrollments"],
  "systemName": "Example SIS",
  "systemCode": "example-sis",
  "districtDefaults": [
    {
      "name": "North Valley District",
      "sourcedId": "north-valley-district"
    }
  ],
  "schoolNames": ["North Valley High School", "North Valley Middle School"],
  "schoolDefaults": [
    {
      "name": "North Valley High School",
      "sourcedId": "north-valley-high",
      "districtName": "North Valley District",
      "domain": "northvalley.example.edu",
      "counts": {
        "studentsPerSchool": 1500,
        "teachersPerSchool": 32,
        "adminsPerSchool": 6,
        "parentsPerStudent": 2,
        "coursesPerSchool": 8,
        "classesPerSchool": 12
      }
    }
  ],
  "gradeBands": ["06", "07", "08", "09"],
  "courseNames": ["Mathematics", "Science", "English Language Arts"],
  "schoolYear": {
    "title": "2025-2026",
    "year": "2026",
    "startDate": "2025-08-01",
    "endDate": "2026-06-30",
    "termTitle": "Fall Term",
    "termStartDate": "2025-08-01",
    "termEndDate": "2025-12-20"
  },
  "counts": {
    "districts": 1,
    "schoolsPerDistrict": 2,
    "studentsPerSchool": 50,
    "teachersPerSchool": 6,
    "adminsPerSchool": 2,
    "parentsPerStudent": 2,
    "coursesPerSchool": 8,
    "classesPerSchool": 12
  },
  "idPrefixes": {
    "district": "district",
    "school": "school",
    "student": "student",
    "teacher": "teacher",
    "admin": "admin",
    "parent": "parent",
    "course": "course",
    "class": "class",
    "enrollment": "enrollment",
    "role": "role",
    "schoolYear": "schoolYear",
    "term": "term"
  }
}
```

Use `districtDefaults` when a district needs a stable sourcedId instead of the generated `district-1` style IDs. `districtNames` is still supported for simple named districts without fixed IDs.

`schoolDefaults` entries are useful when specific schools should have their own roster sizes. A school default can include:

- `name`
- `sourcedId`
- `districtName`
- `domain`
- `counts`
- `gradeBands`
- `courseNames`

School-level `sourcedId`, `counts`, `gradeBands`, `courseNames`, and `domain` override the global config for that school only. When `domain` is set, generated users for that school receive email addresses on that domain.

Run it:

```bash
pnpm exec oneroster generate --config ./oneroster.config.json --out ./oneroster.zip
```

Override config values with flags:

```bash
pnpm exec oneroster generate \
  --config ./oneroster.config.json \
  --out ./oneroster-small.zip \
  --students-per-school 10
```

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

The same option can be set in config:

```json
{
  "mode": "delta",
  "files": ["users", "enrollments"],
  "counts": {
    "studentsPerSchool": 25,
    "teachersPerSchool": 2,
    "parentsPerStudent": 0,
    "coursesPerSchool": 1,
    "classesPerSchool": 1
  }
}
```

Accepted file names are either dataset keys or CSV file names:

- `academicSessions` or `academicSessions.csv`
- `orgs` or `orgs.csv`
- `courses` or `courses.csv`
- `classes` or `classes.csv`
- `users` or `users.csv`
- `roles` or `roles.csv`
- `enrollments` or `enrollments.csv`

When a selected-file export omits referenced target files, validation allows those references to point to records that already exist in the receiving system. Full bulk snapshots still validate cross-file references strictly.

## Validate A ZIP Or Directory

Validate a ZIP:

```bash
pnpm exec oneroster validate ./oneroster.zip
```

Validate an extracted directory of CSV files:

```bash
pnpm exec oneroster validate ./oneroster-csv-directory
```

Validation checks:

- CSV headers and required fields
- OneRoster enum values
- sourcedId formatting
- bulk and delta status rules
- manifest consistency
- cross-file references between orgs, users, courses, classes, roles, enrollments, and academic sessions
