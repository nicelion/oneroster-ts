# OneRoster web app

This private SvelteKit app uses the public exports of the local `@nicelion/oneroster-ts` and `@nicelion/oneroster-generator` packages. Run the following commands from the workspace root.

```sh
pnpm install
pnpm dev
```

Turbo builds both packages first, then starts the app at `http://127.0.0.1:5173` by default. If you edit either package while the app is running, rebuild both with `pnpm --filter @nicelion/oneroster-generator... build`.

## District profiles

Select **New district** to name a district and add schools. The district and each school can have an abbreviation. Each school also has its own roster sizes and optional `sourcedId` override. **Advanced settings** holds the generation seed, the district's `sourcedId` override, ID prefixes, and email templates. Save the district to return to the home list, then select it there to edit its profile.

The **Email templates** section lists the variables you can use and previews each template with sample names and the selected school's abbreviation. For example, `{firstName}.{lastName}@{schoolAbbreviation}.{districtAbbreviation}.example.test` previews as `alex.rivera@middle.pv.example.test` when the school abbreviation is `middle` and the district abbreviation is `pv`.

The app creates a SQLite database at `apps/web/.data/districts-v2.sqlite` on first use. The shared CSV contract changes stored snapshots. Older `districts.sqlite` files remain untouched. If you configured a legacy database, point `ONEROSTER_WEB_DB` at a new file. Profiles remain available after the server restarts. Set `ONEROSTER_WEB_DB` to an absolute path to use a different database. Saving a profile persists configuration only.

## Roster changes

Open **Roster changes** from the district settings after generating a baseline. Pick an Effective date and the operations to apply, then preview the changes before saving a revision.

The app validates the complete snapshot before saving a scenario. End assignments after their start date. For undated enrollments, choose an end date after the first day of the class term. When a new primary role supersedes an ended primary role at the same organization, the historical row keeps its ID and dates and becomes secondary. An aide has the standard `aide` staff role in `roles.csv` and the extended `ext:aide` enrollment role in `enrollments.csv`.

Creating a school year and copying its classes do not assign people by themselves. Use **Class placement** to add enrollments for returning students or staff without replacing prior enrollments. To use copied classes in the same run, select **Preview copied classes** before choosing those classes for placements, arrivals, or transfers. Review the full scenario before saving.

## Roster exports

Set the school year and term under **Academic calendar**, then save the district. Open **Roster exports** and select **Generate baseline** to save the district's roster records. Later edits to district settings leave that baseline intact.

Select **Create complete Bulk export** to include the full saved revision and its history. For a test that needs only certain CSVs, use **Custom file-selection test**. Its picker includes required files automatically, and the ZIP manifest reflects what ships. Open any included CSV to search or page through its rows. **Export history** keeps each ZIP available for preview and repeat download.

`pnpm check` runs the app's typecheck, server tests, and build alongside the library and CLI checks. The web server tests include a smoke test that generates, validates, packages, and parses a synthetic roster through the workspace dependency.

## Browser tests

The component and end-to-end tests use Chromium and run separately from `pnpm check`. Install Playwright's Chromium once after installing or updating Playwright.

```sh
pnpm --filter @nicelion/oneroster-web exec playwright install chromium
pnpm --filter @nicelion/oneroster-web test:browser
pnpm --filter @nicelion/oneroster-web test:e2e
```

The end-to-end suite builds the app and its library dependency through Turbo, then starts Vite preview on `127.0.0.1:4173` with a temporary database.
