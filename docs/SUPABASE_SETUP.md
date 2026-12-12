# Supabase connection

The repository originally connected to project `ndusjwlcvdovdjmivxkj` using a public publishable key. This version retains that public configuration in `src/lib/supabase.js` to preserve the existing deployment. Browser code does not use a service-role key.

## Existing data contract

The catalogue reads these fields from `public.recipes`:

```text
id, slug, name, region, category, prep_minutes, difficulty,
description, image_url, ingredients, steps
```

The query filters `is_published = true` and orders by `created_at DESC`. Ingredients and steps are arrays of strings. Invalid/incomplete rows are ignored. Only exact, untouched original prototype rows receive the complete local editorial upgrade. Their public content baseline was read on 2026-12-12 and is stored in `src/data/published-baseline.js`. A changed same-slug row overrides the local recipe; additional valid slugs extend the catalogue. Explicitly changed image URLs are honored. An unchanged original photo URL receives the locally bundled photo upgrade. Because the current remote schema has no serving-size/tip fields, changed remote recipes do not inherit potentially stale local portions or cooking tips.

The contact form inserts **name, email, message** into `public.contact_messages`. The visitor must explicitly submit the form. A successful backend response is required for the received confirmation. Contact submission is not tested against live production as part of automated checks.

## Use another project

1. Create/select the intended development project.
2. Review `supabase/migrations/001_madura_store.sql` against the existing schema before applying anything. It is a historical migration, not an idempotent production repair script; do not blindly rerun it on a shared database.
3. Verify that anonymous reads expose only published recipes, and that visitors cannot read contact messages.
4. Set a public project URL and publishable/anon key via `.env.local` or GitHub repository variables. `VITE_*` values are embedded in the public build.
5. Test a published recipe read in development. Test contact delivery with a deliberate test message only in the intended development project.
6. Configure a protected server endpoint/rate limiting and the associated database access policy if public contact abuse prevention is required. Client validation and a honeypot do not replace this control.

## Explicit local mode

Set `VITE_OFFLINE_MODE=true` and rebuild to skip all Supabase requests. Search, favorites, recipes, cooking checklists, shopping, printing, and local drafts remain available. This option does not cache an entire website for first-time offline navigation; it controls the data connection.

No database schema, RLS policy, storage bucket, or project setting is changed by this implementation. Claims in older documentation that migrations had been applied or owner roles provisioned are not treated as verified facts.
