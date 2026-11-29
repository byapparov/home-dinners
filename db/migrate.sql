\set ON_ERROR_STOP on

BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('home-cooking:migrations', 0));
CREATE SCHEMA IF NOT EXISTS home_cooking;
CREATE TABLE IF NOT EXISTS home_cooking.schema_migrations (
    version text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);

SELECT EXISTS (
    SELECT FROM home_cooking.schema_migrations WHERE version = '001_catalogue'
) AS applied \gset
\if :applied
\else
    \ir migrations/001_catalogue.sql
    INSERT INTO home_cooking.schema_migrations (version) VALUES ('001_catalogue');
\endif

SELECT EXISTS (
    SELECT FROM home_cooking.schema_migrations WHERE version = '002_catalogue_pages'
) AS applied \gset
\if :applied
\else
    \ir migrations/002_catalogue_pages.sql
    INSERT INTO home_cooking.schema_migrations (version) VALUES ('002_catalogue_pages');
\endif

SELECT EXISTS (
    SELECT FROM home_cooking.schema_migrations WHERE version = '003_product_life'
) AS applied \gset
\if :applied
\else
    \ir migrations/003_product_life.sql
    INSERT INTO home_cooking.schema_migrations (version) VALUES ('003_product_life');
\endif

SELECT EXISTS (
    SELECT FROM home_cooking.schema_migrations WHERE version = '004_household_state'
) AS applied \gset
\if :applied
\else
    \ir migrations/004_household_state.sql
    INSERT INTO home_cooking.schema_migrations (version) VALUES ('004_household_state');
\endif

SELECT EXISTS (
    SELECT FROM home_cooking.schema_migrations WHERE version = '005_quality_marks'
) AS applied \gset
\if :applied
\else
    \ir migrations/005_quality_marks.sql
    INSERT INTO home_cooking.schema_migrations (version) VALUES ('005_quality_marks');
\endif
COMMIT;
