---
slug: /library/validation
sidebar_position: 4
---

# Validate a file set

Use `validate` to decide whether to accept an upload or to check records before a user publishes them. If you also need typed rows or output files, use the diagnostics from `parse` or `write` directly.

## Require the files your application needs

A manifest alone can signal that there are no updates. A full roster import may require users and enrollments even when the exchange would otherwise be valid.

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";

const exchange = createOneRoster({ version: "1.2" });
const roster = createOneRoster({
  version: "1.2",
  requiredFiles: ["users.csv", "enrollments.csv"]
});

const noUpdates = exchange.write({ files: {} });
if (!noUpdates.valid) throw new Error(JSON.stringify(noUpdates.diagnostics));

console.log(exchange.validate(noUpdates.data).valid); // true
const check = roster.validate(noUpdates.data);
console.log(check.valid); // false
console.log(check.diagnostics.map(d => [d.code, d.file]));
// [["required_file", "users.csv"], ["required_file", "enrollments.csv"]]
```

`requiredFiles` applies to reads and writes. Every supplied file is still checked. Use a separate configuration for partial deltas if the sender can omit unchanged files. An unsupported version throws a `RangeError` when you create the API.

## Locate a broken reference

This school names a parent district that the bulk exchange omits.

```ts
import { createOneRoster } from "@nicelion/oneroster-ts";

const api = createOneRoster({ version: "1.2" });
const check = api.validate({
  files: {
    "orgs.csv": {
      mode: "bulk",
      rows: [
        { sourcedId: "002", type: "school", name: "East School", parentSourcedId: "001" }
      ]
    }
  }
});

for (const d of check.diagnostics) {
  console.log(d.severity, d.code, d.file, d.record, d.field);
}
// error missing_reference orgs.csv 2 parentSourcedId
```

Add the district with `sourcedId: "001"` to the same file, as in the [first example](./index.md). A receiver snapshot cannot supply a missing bulk reference.

## Interpret diagnostics

An error makes `valid` false. A warning can accompany a successful result. Check the whole `diagnostics` array since several files or fields can have issues at once.

Use `code` for program logic and `message` for a readable explanation. Each diagnostic includes `file`. When available, `record` counts the header as 1 and a quoted multiline row as one record. `field` identifies the column. Messages omit raw cell values. Keep uploaded filenames and any preview data in mind when deciding what to log.

| Code | What to check |
| --- | --- |
| `read_error`, `invalid_zip` | Verify the path is readable or pass the original ZIP bytes. |
| `missing_file`, `undeclared_file` | Match the manifest declarations to the files actually supplied. |
| `required_file` | Check the integration's required list, even if the manifest declares the file absent. |
| `invalid_header`, `invalid_width` | Check column case and order, trailing metadata, quoting, and blank cells. |
| `empty_file` | Provide at least one row or omit the file and declare it absent. |
| `missing_role` | Include a role for each bulk user. |
| `invalid_reference_type` | Check the target's kind. For example, a class must point to a school. |
| `incomplete_mode`, `mixed_modes` | Check both processing fields on every row in that file. |
| `mode_mismatch` | Inspect the effective mode and correct the publisher's manifest hint. |
| `unresolved_reference`, `missing_reference` | Determine whether the reference must resolve locally or can use [receiver records](./deltas.md). |
