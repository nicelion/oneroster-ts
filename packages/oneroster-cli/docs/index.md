---
slug: /cli
---

# Command-line tool

Install `@nicelion/oneroster-cli` in a pnpm project, then generate and validate a synthetic OneRoster 1.2 CSV ZIP:

```sh
pnpm add -D @nicelion/oneroster-cli
pnpm exec oneroster generate --out ./oneroster.zip --seed 123
pnpm exec oneroster validate ./oneroster.zip
```

For generator flags and configuration examples, see `packages/oneroster-cli/README.md` in the repository.
