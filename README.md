# OneRoster TypeScript

A pnpm and Turborepo workspace for the OneRoster 1.2 CSV library and local ingestion test harness.

- [`packages/oneroster-ts`](packages/oneroster-ts) contains the publishable `@nicelion/oneroster-ts` library and `oneroster` CLI. See the [package documentation](packages/oneroster-ts/README.md) for API and CLI usage.
- [`apps/web`](apps/web) is the private workspace for the future web UI. When adding the app, declare `@nicelion/oneroster-ts` as a `workspace:*` dependency to use the local library.

## Development

Use Node.js 20 or newer and pnpm 9.14.4. From the repository root, install dependencies and run typechecking, tests, and builds through Turborepo.

```bash
pnpm install
pnpm check
```

Run an individual task with `pnpm build`, `pnpm test`, or `pnpm typecheck`. The build writes the CLI to `packages/oneroster-ts/dist/cli.js`.

## Package tarball

Build and pack the library from the repository root.

```bash
pnpm build
pnpm --dir packages/oneroster-ts pack
```
