#!/bin/sh
# Container start: bring the database schema up to date, load the bundled recipes, then serve.
# Both steps are safe to repeat, so every restart or upgrade runs them.
set -eu
PGOPTIONS="-c client_min_messages=warning" psql "$HOME_COOKING_DATABASE_URL" -X -q -o /dev/null -v ON_ERROR_STOP=1 -f db/migrate.sql
node db/seed-catalogue.mjs
exec node server.mjs
