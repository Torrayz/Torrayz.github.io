# Madura Store

**Rasa yang akrab. Cerita yang baru.**

A complete Indonesian recipe journal built with vanilla JavaScript and Vite. Discover familiar food, find a recipe from the ingredients you have, save favorites, and prepare a shopping list. The interface uses warm paper tones, forest green, terracotta, editorial typography, and locally bundled food photography.

## Run locally

Requires **Node.js 22+** and npm.

```bash
npm ci
npm run dev
```

```bash
npm test          # Domain, persistence, validation, and recipe-data regressions
npm run build    # Production output in dist/
npm run preview  # Preview the production build
```

The published user site is intended for the root of `https://torrayz.github.io/`. `vite.config.js` preserves the original HTML URLs in the production build.

## What works

| Area | Behavior |
| --- | --- |
| Recipe collection | Search by multiple words across recipe, region, description, and ingredients; category filters; fastest/name sorting; useful empty states and one-click reset |
| Saved recipes | Favorites persist locally, remain active while searching/filtering, and synchronize across tabs |
| Ingredient finder | Comma-separated ingredients are de-duplicated and matched against actual ingredients; results rank by match count, then cooking time |
| Recipe details | Ingredient quantities, cooking instructions, estimated time, portions when known, cooking tips, and photo credits |
| Cooking checklist | Step completion persists per recipe, with a progress indicator and reset |
| Sharing and printing | Each recipe has a deep link such as `/#resep=nasi-goreng`; native sharing, clipboard fallback, selectable link fallback, and a print layout |
| Shopping list | Add a recipe's ingredients or custom items, prevent duplicates, check off items, remove one item, confirm clearing the list, and copy/download the list |
| Contact | Validated submit, pending/error/success states, timeout, double-submit prevention, and optional explicit local draft saving; only a successful backend response shows “received” |
| Resilience | Six bundled recipes and local photographs render immediately; remote catalogue failure does not block search, favorites, cooking, or shopping |
| Accessibility | Semantic landmarks, skip link, labeled controls, pressed/expanded states, native focus-trapped dialogs, Escape dismissal, visible focus, and reduced-motion support |
| Mobile | Responsive navigation, two-column compact recipe grid, full-screen recipe details, and an accessible shopping drawer |

Favorites, cooking progress, shopping items, and explicitly saved contact drafts remain in **this browser**. They are not synced to a user account. Clearing browser data removes them. Corrupt or blocked local storage safely falls back to in-memory state.

## Data connection

The original public client connection to the `torray-workspace` Supabase project is retained for compatibility. The app only reads published rows from `recipes` and submits user-approved contact form data to `contact_messages`. It makes **no administration or recipe-editing requests**.

The project URL and publishable client key are public browser configuration, not database administration credentials. Optional `.env.local` overrides:

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
VITE_OFFLINE_MODE=false
```

Use `VITE_OFFLINE_MODE=true` for a deterministic local catalogue without any Supabase requests. The contact form will explain that sending is unavailable; draft saving still works. No fake contact success is displayed.

Published records are validated before joining the local catalogue. Records with malformed ingredient/step arrays cannot break rendering. An exact content baseline of the six original public seed rows is stored in `src/data/published-baseline.js`. Unchanged prototype rows use the complete bundled editorial versions. If an editor changes a published row, that remote content is honored; new slugs extend the collection. An unchanged original image URL still receives its bundled, attributed photo upgrade, while an explicitly changed HTTPS image URL is honored. Invalid/failed images have a local fallback.

See [database setup](docs/SUPABASE_SETUP.md) and [architecture](docs/ARCHITECTURE.md) for the exact contract. The repository does not prove the deployed database's full RLS state, membership provisioning, or anti-spam controls. This change does not apply migrations or modify live data.

## Deploy

- Pull requests into `master` and other branch pushes run tests and the production build in `ci.yml`.
- A push to `master` runs the Pages build, then deploys the verified `dist/` artifact.
- Pages must use **GitHub Actions** as its source in repository settings.
- Optional repository variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_OFFLINE_MODE` override the defaults at build time. Secrets/service-role keys must never be put in `VITE_*` variables.
- No deployment or database setting is changed by building this branch.

## Legacy links

`home.html`, `produk.html`, `contak.html`, and the five original `assets/makanan/*.html` URLs redirect to the appropriate modern section or recipe. An informative `404.html` returns visitors to the collection. The broken Studio link and placeholder email have been removed; this is a finished public recipe experience, without an unfinished admin screen.

## Project structure

```text
src/app.js              UI state and event handling
src/styles.css          Responsive design system and print styles
src/data/recipes.js      Complete local recipe collection
src/lib/domain.js       Pure search, matching, validation, and storage helpers
src/lib/supabase.js     Public client configuration
public/images/         Bundled food photography
public/404.html         Missing-page fallback
supabase/migrations/   Existing schema reference, not auto-applied
```

## Photography and verification

Attributions and license links are in the site's **Kredit foto** dialog and [ASSETS.md](docs/ASSETS.md). Wikimedia photographs retain their original licenses. No paid stock assets are required.

[QA.md](docs/QA.md) records the verification scope and repeatable manual checks. Estimated recipe times are guidance; cooking equipment and ingredient sizes can change the required time.
