# Architecture

## Runtime

Madura Store is a static Vite application using JavaScript ES modules. `index.html` supplies semantic page structure; `src/app.js` manages the catalogue, forms, native dialogs, deep links, and event delegation. There is no runtime framework or external JavaScript CDN dependency.

Local recipes render immediately. An optional Supabase request retrieves up to 200 published recipes, validates them, and merges them by slug. Exact content signatures in `src/data/published-baseline.js` identify only the untouched original public prototype rows: those use the more complete bundled versions. Any later content edit makes the published recipe authoritative, and new slugs append. The comparison ignores operational timestamps but includes all displayed content fields. A changed image URL is honored; unchanged old photo URLs receive the bundled photo upgrade. Unavailable, slow, empty, or malformed responses leave the bundled collection usable. The read timeout is eight seconds. The original public project's configuration is retained; environment overrides are evaluated at build time.

## State

- `category`, `savedOnly`, `pantryQuery`, search text, and sort order compose one catalogue query. A new pantry search resets unrelated filters and ranks actual ingredient matches.
- Favorites use the legacy `madura:favorites` key. IDs remain stable across local and remote records.
- `madura:shopping` migrates old string arrays to `{ text, checked }[]`. Entries are normalized and de-duplicated without discarding completed items.
- Cooking progress is stored per recipe at `madura:cooking:<slug>`.
- Contact drafts are saved only when the visitor presses **Simpan draf**. Name, email, and message stay in the current browser until a successful submission removes the draft.
- Failed storage access uses memory for the current visit and shows a clear message. Cross-tab storage events update favorites and shopping lists.

`src/lib/domain.js` contains the pure validation/search/persistence helpers used by tests.

## Links and dialogs

A recipe's canonical in-app share link is `/#resep=<encoded-slug>`. Opening a card creates a history entry; browser Back/Forward changes recipe visibility. Native `<dialog>` elements provide focus confinement, Escape handling, and focus restoration. Recipe printing removes navigation and interactive controls.

Legacy HTML pages are retained as simple redirects. A Vite plugin copies them into the build so old external links continue to work on GitHub Pages.

## Rendering boundaries

- Text interpolated into HTML is escaped.
- Remote images accept only HTTPS URLs; local paths are restricted to same-origin absolute paths.
- Invalid remote recipe data is ignored, rather than passed into rendering.
- No dynamic HTML is accepted from recipe descriptions or contact responses.
- Contact submission is disabled while pending and uses a twelve-second timeout. An error preserves the form input. Success is shown only after a successful backend insert.
- Client validation and the honeypot reduce accidental/naive spam only. They are not authorization or server-side rate limiting. Deployed RLS and abuse controls must be managed on the backend.

## Assets and build

Seven photographs are bundled locally. Fonts are self-hosted (DM Sans and DM Serif Display, SIL Open Font License) with system/Georgia fallbacks; the design does not require an external font CDN. Dependencies are pinned by `package-lock.json`; `npm ci` produces a repeatable install. Vite is patched within its existing major version after dependency audit.

This branch does not apply SQL, provision an owner, or publish a content-management dashboard.
