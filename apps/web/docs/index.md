---
slug: /ingestion-harness
---

# Local ingestion harness

Use the local web app to simulate a district publishing synthetic rosters to a separate receiving application. The harness saves district profiles, roster revisions, and export ZIPs in a local SQLite database.

1. Run `pnpm install` and `pnpm dev` from the workspace root, then open [the harness](http://127.0.0.1:5173).
2. Create a district, add schools, and set the academic calendar. Save the profile.
3. Open **Roster exports** and select **Generate baseline** to save the first roster snapshot.
4. To make a dated change, open **Roster changes**, pick an effective date, and preview the scenario before saving a revision.
5. Open **Roster exports** to create a complete bulk ZIP for the saved revision. You can download the same ZIP again from **Export history**.

The `apps/web/README.md` file in your checkout covers district settings, database configuration, and custom export options.
