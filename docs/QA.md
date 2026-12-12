# Verification

## Recorded verification — 2026-12-12

- 14 domain regression tests passed, including unchanged baseline upgrades, later same-slug edits, and appended published recipes.
- Production build passed with all eight legacy redirects, local photos, and locally hosted fonts.
- Dependency audit reported zero vulnerabilities after the same-major Vite patch to 6.4.6.
- Independent Chromium review at 1440 × 1000 and 390 × 844 found no horizontal overflow, broken images, or JavaScript page exceptions. Automated axe checks reported zero WCAG A/AA violations on both homepage viewports after contrast fixes.
- Seven functional browser groups passed: composed search/category/saved filters, recipe deep links and cooking progress, shopping persistence with cancel/confirm clearing, pantry matches/empty states, contact drafts and failure/success states, mobile menu/no overflow, and no uncaught exceptions. Catalogue reads and contact responses were mocked; no production message or cloud mutation occurred.

## Preview captures

The final default catalogue was rendered with the **exact original published baseline mocked locally**. These are clean viewport captures at JPEG quality 82, with local fonts loaded and no saved favorites or open dialogs:

- [Desktop preview — 1440 × 1000](previews/desktop.jpg)
- [Mobile preview — 390 × 844](previews/mobile.jpg)

## Targeted catalogue reconciliation check

A follow-up Chromium regression on 2026-12-12 exercised the final rendered detail UI against three simulated Supabase responses:

| Fixture | Verified behavior | Result |
| --- | --- | --- |
| Exact original published baseline | All six recipes remain; Nasi Goreng displays the complete bundled ingredient quantities, five cooking steps, and two portions | Passed |
| Edited record with the existing `nasi-goreng` slug | Published title, description, ingredients, steps, image URL, and cooking time replace the original; stale local portions and tips are omitted | Passed |
| Valid new published slug | A seventh recipe is appended, its detail content matches the published record, and its direct link opens after a reload | Passed |

All six catalogue GET requests were intercepted by the browser fixture. Other nonlocal traffic was blocked; the edited external image URL was fulfilled from a local image fixture. No real cloud read, contact submission, or database write occurred. The run reported no JavaScript page exceptions. Both screenshot viewports were checked for horizontal overflow.

## Automated checks

Run from the repository root:

```bash
npm ci
npm test
npm run build
npm audit
```

The domain suite covers composed search/category filters, ingredient matching and duplicate inputs, stable sorting, HTML escaping, image URL validation, malformed remote records, blocked/corrupted storage, migration of previous shopping lists, preservation of checked items, and completeness/local images for all bundled recipes.

The build includes all historical HTML redirects and bundled image assets. Pull request CI runs the unit suite and production build; Pages deployment occurs only from `master`.

## Browser acceptance checks

1. Open the page at desktop and 390px mobile widths. All content remains readable without horizontal page scrolling.
2. Search a region and an ingredient; combine category and saved-only filters; reset restores the complete collection and pressed states.
3. Save a recipe, reload, and open the saved collection. Remove the last favorite and verify an informative empty state.
4. Search pantry ingredients `telur, nasi`; recipes match actual ingredient arrays and ranking reflects all submitted ingredients.
5. Open a recipe, check cooking steps, close, reopen, and reload its deep link. Completed steps persist. Browser Back/Forward restores dialog visibility.
6. Add recipe ingredients twice; duplicates are not added. Check items, reload, remove one, add a custom ingredient, and cancel/confirm clearing the whole list.
7. Navigate recipe, shopping, and credits dialogs with Tab and Escape; focus stays inside an open dialog and returns to the trigger on close.
8. Copy/share a recipe link; open it in a fresh tab and confirm the correct recipe opens. Print preview contains the recipe without navigation controls.
9. Block Supabase requests and corrupt the local storage values. The page and local collection remain usable.
10. Save a contact draft and reload. Submit with a mocked success/error response; verify pending state, preserved inputs on error, and no fake success. Do not send automated test messages to the live table.
11. Open each original `home.html`, `produk.html`, `contak.html`, and `assets/makanan/*.html` link against the built output.
12. Turn on reduced motion and keyboard-only navigation; verify a visible focus indicator and meaningful labels.

Automated browser accessibility checks supplement manual review and do not establish exhaustive WCAG compliance. No live database changes or production contact submissions are required to run these checks.
