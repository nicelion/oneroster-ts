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

## Generate and replay from JSON

Use the [shared configuration](../../oneroster-generator/docs/index.md#share-a-district-configuration) with `pnpm exec oneroster generate --config district.json --out baseline.zip`. Choose output with `--mode` and `--files`.

Download a simulation from **Roster changes** in the web harness or serialize a generator `Simulation`. Run the following command in CI.

```sh
oneroster replay simulation.json --out final.zip
```

The command prints one JSON object to stdout. Check `valid` and `diagnostics` for execution failures, then `passed` and `mismatches` for unmet assertions. Both kinds of failure exit with status 1. A valid run lists per-step summaries and resolved operations, plus the final revision ID. Omit `--out` for checks alone. The CLI writes the final bulk ZIP only after a passing run. Keep the harness archive for exact retries and check observed receiver results there.
