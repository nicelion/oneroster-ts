# OneRoster TypeScript

A pnpm and Turborepo workspace for the OneRoster 1.2 CSV library and local ingestion test harness.

- [`packages/oneroster-ts`](packages/oneroster-ts/README.md) is the publishable `@nicelion/oneroster-ts` library for parsing, validation, generation, and ZIP handling.
- [`packages/oneroster-cli`](packages/oneroster-cli/README.md) is the publishable `@nicelion/oneroster-cli` package that provides the `oneroster` command.
- [`apps/web`](apps/web) is the private workspace for the future web UI. When adding the app, declare `@nicelion/oneroster-ts` as a `workspace:*` dependency to use the local library.

## Development

Use Node.js 20 or newer and pnpm 9.14.4. From the repository root, install dependencies and run typechecking, tests, and builds through Turborepo.

```bash
pnpm install
pnpm check
```

Run an individual task with `pnpm build`, `pnpm test`, or `pnpm typecheck`. After building, run the CLI from the repository root with `node packages/oneroster-cli/dist/cli.js`.

## Package tarballs

Build and pack both packages from the repository root.

```bash
pnpm build
pnpm --dir packages/oneroster-ts pack
pnpm --dir packages/oneroster-cli pack
```

Publish the library before the CLI so the CLI's library dependency is available to install.
