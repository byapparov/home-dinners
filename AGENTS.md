# AGENTS.md

Notes for coding agents and contributors working on Home Dinners. The [README](README.md) covers installing and using the planner. This file covers how the code fits together and how to change it.

## Read first

- **[ARCHITECTURE.md](ARCHITECTURE.md)**: components, data rules, the planning model and the numbered decisions. Check a change against it before writing code.
- **[GLOSSARY.md](GLOSSARY.md)**: the project's vocabulary. Use its terms with its meanings in code, tests, commits and interface text.

Both are maintained documents. **Do not edit `ARCHITECTURE.md` or `GLOSSARY.md`** unless the maintainer has asked for that change, and then do it in its own pull request with no other changes. If your work needs a new term, or conflicts with a decision, stop and say so in the pull request or an issue rather than working around it. `.github/CODEOWNERS` makes the maintainer the required reviewer for these files.

## What it is

A household weekly dinner and grocery planner. One small Node server (no framework, one dependency: `pg`) serves a static browser app and a JSON API. Postgres stores the recipe catalogue, retailer products and prices, and the household's shared plan. Everyone on the home network opens the same page, and they all see the same plan.

## Layout

```
AGENTS.md                  This file (CLAUDE.md points here)
ARCHITECTURE.md            Maintained: components, data rules, decisions
GLOSSARY.md                Maintained: project vocabulary
.github/CODEOWNERS         Makes the maintainer the reviewer for the maintained documents
server.mjs                 HTTP server: static files from public/ plus the JSON API
public/                    The browser app: plain ES modules, no build step
  index.html, styles.css   Page shell and styles
  app.mjs                  UI: rendering, events, saving the household plan to /api/state
  planner.mjs              Pure planning logic: weeks, menus, baskets, pack choice, prices
  catalogue.mjs            Built-in retailers, ingredients, packs, recipes and example pantry
  classics.mjs             Extra classic recipes and recipe countries (flags)
  fonts/, images/          Self-hosted fonts (OFL) and recipe photos (.webp)
db/
  migrate.sql              Runs migrations/ in order under an advisory lock; safe to rerun
  migrations/NNN_*.sql     Schema changes, each applied once and recorded in schema_migrations
  catalogue.mjs            databaseUrl(), seedCatalogue(), readCatalogue(): page shape <-> tables
  household.mjs            validState(), loadHousehold(), saveHousehold(), importHousehold()
  products.mjs             Imports retailer product files (packs, prices, shelf life)
  seed-catalogue.mjs       CLI: npm run db:seed
  import-products.mjs      CLI: npm run db:import -- db/imports/<file>.json
  import-household.mjs     CLI: npm run db:import-household -- <file> [--replace]
  imports/                 Product files observed on retailer sites
  smoke.sql                Manual SQL smoke check of the schema (rolls back)
deploy/
  start.sh                 Container entry: migrate, seed, then start the server
  home-dinners.service     systemd user unit for running from a source checkout
tests/                     node:test suites (npm test)
compose.yaml, Dockerfile   The Docker install: app + Postgres 16
data/                      Local, git-ignored: the earlier file-based household plan
```

## How data flows

- **Catalogue.** `GET /api/catalogue` reads recipes, ingredients, packs and the latest prices from Postgres (`db/catalogue.mjs` `readCatalogue`). If that fails, the page falls back to the catalogue built into `public/catalogue.mjs`. `npm run db:seed` copies the built-in catalogue into the database. Rerun it after editing recipes or packs.
- **Household plan.** `GET`/`PUT /api/state` read and save one versioned JSON row in `household_state`. A `PUT` sends the version it started from. A stale version gets `409` with the current copy, and a database error gets `503`. In both cases the browser keeps its own copy in localStorage. `createApp({ store })` takes any `{ load, save }` store: `databaseStore()` is the default, and `fileStore(path)` is used when `HOME_COOKING_STATE` is set.
- **Basket transfer.** `POST /api/transfer` sends a basket to Samsung Food (Whisk) when `WHISK_API_TOKEN` is set. `GET /api/config` tells the page whether that is available.
- **Planning.** All basket, pack and price calculations live in `public/planner.mjs`, which has no DOM or network code, so `tests/planner.test.mjs` can test it directly.

## Commands

```sh
npm install
docker compose up -d --wait db                                                    # Postgres on 127.0.0.1:54329
docker compose exec -T db psql -X -U home_cooking -d home_cooking -f /db/migrate.sql
npm run db:seed
npm start                                                                         # http://127.0.0.1:3005
npm test                                                                          # all suites
node --test tests/planner.test.mjs                                                # one suite
docker compose up -d --build --wait                                               # full Docker install
```

The database tests (`*-db.test.mjs`) use the Compose database inside transactions that are always rolled back. They skip themselves when the database or a needed migration is missing, so run the migrations before trusting a green run.

## Making changes

- **Branches.** `main` is the published branch. Start every piece of work on a new branch from an up-to-date `main`: `git checkout main && git pull --ff-only && git checkout -b feature/<name>`. Never push with `--no-verify`.
- **Schema changes.** Add `db/migrations/NNN_name.sql` that begins with `SET LOCAL search_path = home_cooking, pg_catalog;`. Then add a matching guarded block at the end of `db/migrate.sql`, before `COMMIT`. Never edit a migration that has already been applied. Add a new one instead.
- **Recipes and packs.** Edit `public/catalogue.mjs` or `public/classics.mjs`, then run `npm run db:seed`. Prices are integer pence, and amounts are grams, millilitres or counts.
- **Retailer products.** Add a JSON file under `db/imports/` in the shape described at the top of `db/products.mjs`, then run `npm run db:import -- <file>`.
- **Household state shape.** `validState` in `db/household.mjs` is the contract between browsers and the server. Keep old saved plans loadable when you change it.
- **Names.** The app is called Home Dinners, but the database, user, schema, `HOME_COOKING_*` environment variables, the `home-cooking.v1` localStorage key and the advisory-lock keys keep the older `home_cooking` name. Renaming them would break existing installs and saved plans.
- **Docker.** Use Compose v2 (`docker compose`, no dash). Machine-specific settings go in the git-ignored `.env` and `compose.override.yaml`, not in `compose.yaml`.
- **Time.** Planning dates are local calendar dates (weeks start on Monday). Observations and delivery slots are stored as timestamps with time zones. Containers run in UTC.
- **No sign-in.** The planner has no authentication and is meant for a trusted home network. Do not expose it to the internet or add features that assume it is private.
- **Secrets.** Never commit `.env`, tokens or household data from `data/`.
