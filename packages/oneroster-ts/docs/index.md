---
slug: /library
---

# TypeScript library

Use the same [OneRoster 1.2 CSV binding](https://www.imsglobal.org/spec/oneroster/v1p2/bind/csv/) for Rostering, Resources and Gradebook exchanges in Node and browsers.

```sh
pnpm add @nicelion/oneroster-ts
```

## Check an incoming ZIP

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";

const api = createOneRoster({ version: "1.2", requiredFiles: ["users.csv"] });
const result = api.parse("./oneroster.zip");
for (const issue of result.diagnostics) {
  console.log(issue.severity, issue.code, issue.file, issue.record, issue.field);
}
if (result.valid) {
  const users = result.data.files["users.csv"];
  console.log(users?.mode, users?.rows.length);
}
```

Node accepts paths to ZIPs and extracted directories. Both runtimes accept ZIP bytes and arrays of named CSVs with a string or byte array in each `content` property. Use `await api.parse(file)` for a browser ZIP upload. Call `validate` instead when you only need diagnostics.

The integration's required files are additional checks. Without them, a Manifest alone can signal no changes. The library checks every supplied file and reports unresolved external Delta references as warnings. Configure `receiverSnapshot` with a previously parsed file set to require those targets to exist in the upload or receiver data.

## Generate and export a roster

```ts
import { createOneRoster, generateOneRosterFileSet } from "@nicelion/oneroster-ts";

const api = createOneRoster({ version: "1.2" });
const district = generateOneRosterFileSet({ seed: 42, schoolNames: ["East", "West"] });
const zip = api.write(district, "zip");
if (zip.valid) console.log(zip.data.byteLength);
else console.error(zip.diagnostics);
```

Pass your own `AuthoredFileSet` or the `data` from a successful parse to the same writer. Omit the second argument to get named CSVs with a generated Manifest. The [library README](https://github.com/nicelion/oneroster-ts/tree/main/packages/oneroster-ts) covers authored records, partial Delta exports and migration from the previous dataset API.
