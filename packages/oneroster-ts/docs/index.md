---
slug: /library
---

# TypeScript library

Use `@nicelion/oneroster-ts` to generate, parse, and validate OneRoster 1.2 CSV rostering data.

```sh
pnpm add @nicelion/oneroster-ts
```

Parse and validate a ZIP in Node.js:

```ts
import { parseOneRosterCsv } from "@nicelion/oneroster-ts";

const result = await parseOneRosterCsv("./oneroster.zip");

if (result.valid) {
  console.log(result.dataset.users.length);
} else {
  console.error(result.errors);
}
```

For generation, ZIP writing, and browser examples, see `packages/oneroster-ts/README.md` in the repository.
