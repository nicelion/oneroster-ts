# oneroster-ts

Type-safe OneRoster CSV generation, parsing, and validation for TypeScript.

This package currently targets the OneRoster CSV Binding 1.2 rostering files:

- `manifest.csv`
- `academicSessions.csv`
- `orgs.csv`
- `courses.csv`
- `classes.csv`
- `users.csv`
- `roles.csv`
- `enrollments.csv`

## Install

```bash
pnpm add @nicelion/oneroster-ts
```

Install `@nicelion/oneroster-cli` for the `oneroster` command.

## Library Usage

Generate, validate, write, and parse a OneRoster ZIP from TypeScript.

```ts
import {
  generateOneRosterDataset,
  parseOneRosterZip,
  validateOneRosterDataset,
  writeOneRosterZip
} from "@nicelion/oneroster-ts";

const dataset = generateOneRosterDataset({
  seed: 123,
  counts: {
    districts: 1,
    schoolsPerDistrict: 1,
    studentsPerSchool: 10
  }
});

const validation = validateOneRosterDataset(dataset);

if (!validation.valid) {
  console.error(validation.errors);
}

await writeOneRosterZip(dataset, "./oneroster.zip");

const parsed = await parseOneRosterZip("./oneroster.zip");
```

Known OneRoster list fields are decoded as arrays for application code. For example, `orgSourcedIds`, `agentSourcedIds`, and `termSourcedIds` come back as arrays even though they are stored as comma-separated CSV cell values in the ZIP. When writing a dataset, array values are encoded back into CSV-safe comma-list cells automatically.

For ingestion code, `parseOneRosterCsv` is the most flexible parser entry point. It accepts a ZIP path, extracted directory path, `Buffer`, `Uint8Array`, `ArrayBuffer`, Node stream, web stream, Blob-like object, AWS SDK byte-array body, or an S3-style `{ Body }` wrapper:

```ts
import { parseOneRosterCsv } from "@nicelion/oneroster-ts";

const fromZipPath = await parseOneRosterCsv("./oneroster.zip");
const fromDirectory = await parseOneRosterCsv("./oneroster-csv-directory");
const fromBuffer = await parseOneRosterCsv(zipBuffer);
const fromS3 = await parseOneRosterCsv(s3GetObjectResult);
const fromS3Body = await parseOneRosterCsv(s3GetObjectResult.Body);
```

In browser apps such as SvelteKit client components, bundlers resolve a browser-specific build that accepts `File` and `Blob` ZIPs without importing Node-only modules:

```ts
import { parseOneRosterCsv } from "@nicelion/oneroster-ts";

const result = await parseOneRosterCsv(file);
```

If `file` came from a Supabase Storage download, pass the returned `Blob` directly:

```ts
const { data: download } = await supabase.storage
  .from("uploads")
  .download(pathToZip);

if (!download) {
  throw new Error("No OneRoster ZIP downloaded");
}

const result = await parseOneRosterCsv(download);
```

Other exported helpers include:

- `parseOneRosterDirectory(path)`
- `parseOneRosterCsv(input)`
- Zod schemas for supported CSV rows
- inferred TypeScript row and dataset types
- CSV parse/stringify helpers

## Project Checks

Run the full local verification suite from the repository root.

```bash
pnpm check
```

This runs TypeScript typechecking, Vitest tests, and builds across the workspace.
