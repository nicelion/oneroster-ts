# OneRoster web app

This private SvelteKit app uses the public exports of the local `@nicelion/oneroster-ts` package. Run the following commands from the workspace root.

```sh
pnpm install
pnpm dev
```

Turbo builds the library first, then starts the app at `http://127.0.0.1:5173` by default. If you edit the library while the app is running, rebuild it with `pnpm --filter @nicelion/oneroster-ts build`.

`pnpm check` runs the app's typecheck, server tests, and build alongside the library and CLI checks. The web server tests include a smoke test that generates, validates, packages, and parses a synthetic roster through the workspace dependency.

## Browser tests

The component and end-to-end tests use Chromium and run separately from `pnpm check`. Install Playwright's Chromium once after installing or updating Playwright.

```sh
pnpm --filter @nicelion/oneroster-web exec playwright install chromium
pnpm --filter @nicelion/oneroster-web test:browser
pnpm --filter @nicelion/oneroster-web test:e2e
```

The end-to-end suite builds the app and its library dependency through Turbo, then starts Vite preview on `127.0.0.1:4173`.
