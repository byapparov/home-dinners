# Architecture

This document records how Home Dinners is built and the decisions that keep it consistent. The terms it uses are defined in [GLOSSARY.md](GLOSSARY.md).

> **Maintained document.** Only the maintainer changes this file, through a pull request whose purpose is to change it. A code change that breaks a rule here should not be merged until the maintainer has updated this document in its own pull request. See [Changing this document](#changing-this-document).

## Purpose and limits

Home Dinners plans a household's four weekday dinners per week and turns them into two grocery deliveries. It runs on one computer in the home. Everyone on the home network uses the same page and sees the same plan.

The design follows from these limits:

- **One household, one trusted network.** The planner has no accounts or sign-in. It is not built to face the internet.
- **Small enough to read in an afternoon.** One server file, plain browser modules, one runtime dependency (`pg`), and no build step.
- **Runs unattended.** It starts on boot, survives the database or Wi-Fi coming up late, and keeps working in the browser when the server is unavailable.

## Components

```
 Phones and laptops on the home network
 ┌──────────────────────────────────────────┐
 │ public/ (static ES modules)              │
 │  app.mjs ─ UI, localStorage copy          │
 │  planner.mjs ─ pure planning logic        │
 │  catalogue.mjs, classics.mjs ─ built-in   │
 │    catalogue (fallback)                   │
 └──────────────┬───────────────────────────┘
                │ HTTP :3005
 ┌──────────────▼───────────────────────────┐        ┌──────────────────────┐
 │ server.mjs (node:http)                    │──────▶ │ Samsung Food (Whisk)  │
 │  static files, /api/config, /api/catalogue│ HTTPS  │ optional              │
 │  /api/state, /api/transfer                │        └──────────────────────┘
 └──────────────┬───────────────────────────┘
                │ pg
 ┌──────────────▼───────────────────────────┐
 │ Postgres 16, schema home_cooking          │
 │  catalogue, retailer products, prices     │
 │  household_state (the shared plan)        │
 └───────────────────────────────────────────┘
```

| Part | Owns | Must not |
|---|---|---|
| `public/planner.mjs` | Weeks, menus, basket calculation, pack choice, fees and totals | Touch the DOM, storage or network |
| `public/app.mjs` | Rendering, user actions, the localStorage copy, syncing with `/api/state` | Hold planning rules that belong in `planner.mjs` |
| `public/catalogue.mjs`, `classics.mjs` | The built-in catalogue: the seed source and the offline fallback | Hold household data |
| `server.mjs` | HTTP, validation, security headers, choosing a store | Contain planning logic |
| `db/*.mjs` | Moving data between the page shapes and the tables | Be imported by browser code |
| `db/migrations/` | The schema | Change once applied |

## Data

There are three kinds of data, each with its own rules.

**1. Catalogue (reference data).** Retailers, storefronts, ingredients, recipes, products, the links between ingredients and products, and the quality marks with the marks each product carries. The built-in catalogue in `public/` is the source for `npm run db:seed`, which upserts it into Postgres. `GET /api/catalogue` reads it back in the page shape (`db/catalogue.mjs` `readCatalogue`). When that request fails, the page uses the built-in catalogue as it is.

**2. Observations (facts seen over time).** `product_observations` records what a retailer showed at a moment: price, availability, offers and shelf life. Observations are only ever added. Current values come from the `latest_product_observations` view. Packs with prices observed on a retailer's own site replace that retailer's example packs for the same ingredient. Example packs remain only where nothing has been observed.

**3. Household state (the shared plan).** The weekly plans, the pantry, which pantry rows are still examples, and the household's quality preferences. These are kept as one JSON document in the single row of `household_state`, with a version number.

- A save sends the version it started from. The server updates the row only if that version is still current (optimistic concurrency).
- A stale save gets `409` and the current copy, which the browser adopts. A database failure gets `503`.
- Every browser also keeps a copy in localStorage, so the page works without the server and recovers when it returns.
- `validState` in `db/household.mjs` is the contract for the document's shape. Older saved documents must stay loadable.

The schema also defines normalised planning tables (`weekly_plans`, `delivery_slots`, `planned_meals`, `pantry_stock`, `basket_scenarios`, `baskets`, …) and the views `basket_coverage` and `basket_totals`. The pages do not write to them yet. The household document stays the source of truth until a migration moves it there.

## Planning model

`makePlan` in `public/planner.mjs` is the only place baskets are calculated:

1. A week holds four dinners and two deliveries. Dinners 1–2 come with the first delivery and dinners 3–4 with the second.
2. For each delivery, the ingredients its dinners need are added up.
3. Each need is met first from the pantry, then from food carried over from the earlier delivery, and only then by buying packs.
4. Pack choice is made per retailer. When the week's *use quality preferences* setting is on, the packs carrying the most of the marks preferred for that ingredient are kept, if any carry at least one. A preference is never a requirement: when no pack carries a preferred mark, every pack stays in the running. The cheapest remaining option then wins. For short-lived food, spare food counts at half its unit price, and a tie goes to the option with less waste.
5. Spare food from a pack is carried to the next delivery only for ingredients that keep.
6. Totals add the delivery fee, the minimum-order gap and the small-order fee from the retailer's rules.

The same function, given another retailer for one delivery, produces the comparison shown when switching shops. Its results are computed every time and never stored.

## Decisions

Each decision states what we do and why. Changing one is an architecture change.

1. **No build step.** Browser code is plain ES modules served as files, so what runs is what is in the repository.
2. **Planning logic is pure.** `planner.mjs` takes plain data and returns plain data, which keeps it testable with `node:test` alone.
3. **Postgres is the source of truth, and the built-in catalogue is the fallback.** The page must still plan a week when the database is down.
4. **The household plan is one versioned document.** It is saved whole, with optimistic concurrency, and every browser keeps a local copy. It is simple, it has no merge logic, and no one silently loses work.
5. **Money is integer pence. Amounts are grams, millilitres or counts.** Floating-point pounds never appear in stored data.
6. **Observations are only added, never edited.** Prices have a history, and "current" is a view.
7. **Migrations are only added.** `db/migrate.sql` applies each one once, in order, under an advisory lock, and is safe to rerun at every start.
8. **Dates are local calendar dates, and weeks start on Monday.** The starting week is worked out in Europe/London. Moments in time (observations, slots) are stored as `timestamptz`.
9. **Trusted home network, no sign-in.** Defence is limited to the network boundary:
   - same-origin checks on saves
   - request size limits
   - strict security headers and CSP
   - a static-file allowlist

   Exposing the planner beyond the home network needs a new decision first.
10. **Internal names stay `home_cooking`.** The database, schema, environment variables, localStorage key and lock keys keep the original name, so existing installs and saved plans keep working.
11. **Quality marks are a fixed list with explicit kinds.** Products carry marks from `quality_marks`, never free text. Marks are given explicitly in import files and in the built-in catalogue. The only rule applied automatically is brand to range (M&S → `ms`). Marks are not guessed from product names. What the household wants is household data (`markPreferences`), not catalogue data. Preferences rank packs and never exclude them.
12. **Two ways to run.** Docker Compose for households, and a systemd user service from a source checkout for development. Both use the same server and migrations.

## Changing this document

- Only the maintainer edits `ARCHITECTURE.md` and `GLOSSARY.md`. GitHub enforces this through [`.github/CODEOWNERS`](.github/CODEOWNERS) and the protection rules on `main`.
- Each change is its own pull request that explains what changed and why. Code that depends on the change follows in a later pull request.
- Contributors and coding agents who think a change is needed should say so in their pull request or an issue, and leave the edit to the maintainer.
