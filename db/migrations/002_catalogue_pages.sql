SET LOCAL search_path = home_cooking, pg_catalog;

-- Fields the planner pages show or use to order the catalogue.
ALTER TABLE ingredients
    ADD COLUMN position integer UNIQUE CHECK (position >= 0),
    ADD COLUMN aisle text CHECK (btrim(aisle) <> '');

ALTER TABLE recipes
    ADD COLUMN sort_order integer UNIQUE,
    ADD COLUMN side text CHECK (btrim(side) <> ''),
    ADD COLUMN protein text CHECK (btrim(protein) <> ''),
    ADD COLUMN photo text CHECK (photo ~ '^[a-z0-9-]+$'),
    ADD COLUMN cuisine text CHECK (btrim(cuisine) <> ''),
    ADD COLUMN country_code text CHECK (country_code ~ '^[A-Z]{2}$'),
    ADD COLUMN origin_region text CHECK (btrim(origin_region) <> ''),
    ADD COLUMN classic boolean NOT NULL DEFAULT false,
    ADD COLUMN fibre_note text CHECK (btrim(fibre_note) <> ''),
    ADD COLUMN prep_note text CHECK (btrim(prep_note) <> ''),
    ADD COLUMN inspiration_name text CHECK (btrim(inspiration_name) <> ''),
    ADD COLUMN inspiration_url text CHECK (inspiration_url LIKE 'https://%'),
    ADD CONSTRAINT recipes_inspiration_complete CHECK ((inspiration_name IS NULL) = (inspiration_url IS NULL));

-- Ingredient lists and pack choices are shown in a fixed order.
ALTER TABLE recipe_ingredients
    ADD COLUMN position smallint CHECK (position >= 0);

ALTER TABLE ingredient_products
    ADD COLUMN position smallint CHECK (position >= 0);
