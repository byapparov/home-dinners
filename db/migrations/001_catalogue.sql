SET LOCAL search_path = home_cooking, pg_catalog;

CREATE TYPE quantity_unit AS ENUM ('g', 'ml', 'each');
CREATE TYPE availability AS ENUM ('unknown', 'available', 'unavailable');
CREATE TYPE observation_source AS ENUM ('retailer_listing', 'retailer_session', 'retailer_feed', 'manual');
CREATE DOMAIN pence AS integer CHECK (VALUE >= 0);
CREATE DOMAIN quantity AS numeric(12, 3) CHECK (VALUE >= 0 AND VALUE <> 'NaN'::numeric);

CREATE TABLE retailers (
    code text PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> '')
);

-- Each storefront represents one independently checkable basket.
CREATE TABLE storefronts (
    code text PRIMARY KEY,
    retailer_code text NOT NULL REFERENCES retailers (code),
    name text NOT NULL CHECK (btrim(name) <> ''),
    home_url text NOT NULL CHECK (home_url LIKE 'https://%')
);

CREATE TABLE ingredients (
    code text PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    unit quantity_unit NOT NULL,
    can_carry_between_deliveries boolean NOT NULL DEFAULT false
);

CREATE TABLE recipes (
    code text PRIMARY KEY,
    name text NOT NULL CHECK (btrim(name) <> ''),
    servings smallint NOT NULL CHECK (servings > 0),
    minutes smallint NOT NULL CHECK (minutes > 0),
    steps text[] NOT NULL CHECK (cardinality(steps) > 0)
);

CREATE TABLE recipe_ingredients (
    recipe_code text REFERENCES recipes (code),
    ingredient_code text REFERENCES ingredients (code),
    amount quantity NOT NULL CHECK (amount > 0),
    PRIMARY KEY (recipe_code, ingredient_code)
);

CREATE TABLE pantry_stock (
    ingredient_code text PRIMARY KEY REFERENCES ingredients (code),
    amount quantity NOT NULL,
    counted_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
    storefront_code text REFERENCES storefronts (code),
    sku text CHECK (btrim(sku) <> ''),
    name text NOT NULL CHECK (btrim(name) <> ''),
    brand text,
    pack_amount quantity NOT NULL CHECK (pack_amount > 0),
    pack_unit quantity_unit NOT NULL,
    quality_tags text[] NOT NULL DEFAULT '{}',
    product_url text NOT NULL CHECK (product_url LIKE 'https://%'),
    PRIMARY KEY (storefront_code, sku)
);

-- The usable amount is expressed in the ingredient's unit. A 400 g tin can count as one tin.
CREATE TABLE ingredient_products (
    ingredient_code text REFERENCES ingredients (code),
    storefront_code text,
    sku text,
    usable_amount_per_pack quantity NOT NULL CHECK (usable_amount_per_pack > 0),
    PRIMARY KEY (ingredient_code, storefront_code, sku),
    FOREIGN KEY (storefront_code, sku) REFERENCES products (storefront_code, sku)
);

CREATE TABLE weekly_plans (
    week_start date PRIMARY KEY CHECK (extract(isodow FROM week_start) = 1)
);

CREATE TABLE delivery_slots (
    week_start date REFERENCES weekly_plans (week_start),
    slot_number smallint CHECK (slot_number IN (1, 2)),
    planned_on date NOT NULL,
    PRIMARY KEY (week_start, slot_number),
    CHECK (planned_on BETWEEN week_start AND week_start + 6)
);

CREATE TABLE planned_meals (
    week_start date,
    slot_number smallint,
    meal_number smallint CHECK (meal_number IN (1, 2)),
    recipe_code text NOT NULL REFERENCES recipes (code),
    servings smallint NOT NULL DEFAULT 4 CHECK (servings > 0),
    PRIMARY KEY (week_start, slot_number, meal_number),
    FOREIGN KEY (week_start, slot_number) REFERENCES delivery_slots (week_start, slot_number)
);

-- Each row captures a retailer delivery quote at the time it was checked.
CREATE TABLE delivery_options (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    week_start date NOT NULL,
    slot_number smallint NOT NULL,
    storefront_code text NOT NULL REFERENCES storefronts (code),
    location_key text NOT NULL CHECK (btrim(location_key) <> ''),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    observed_at timestamptz NOT NULL,
    availability availability NOT NULL DEFAULT 'unknown',
    delivery_fee_pence pence,
    minimum_order_pence pence,
    small_order_fee_pence pence,
    small_order_threshold_pence pence,
    small_order_threshold_inclusive boolean,
    FOREIGN KEY (week_start, slot_number) REFERENCES delivery_slots (week_start, slot_number),
    UNIQUE (id, storefront_code, location_key),
    UNIQUE (id, week_start, slot_number, storefront_code),
    CHECK (num_nonnulls(small_order_fee_pence, small_order_threshold_pence, small_order_threshold_inclusive) IN (0, 3))
);

CREATE INDEX delivery_options_slot_idx
    ON delivery_options (week_start, slot_number, storefront_code, observed_at DESC);

CREATE TABLE product_observations (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    storefront_code text NOT NULL,
    sku text NOT NULL,
    observed_at timestamptz NOT NULL,
    source observation_source NOT NULL,
    source_url text CHECK (source_url LIKE 'https://%'),
    location_key text CHECK (btrim(location_key) <> ''),
    delivery_option_id bigint,
    scope text GENERATED ALWAYS AS (
        CASE
            WHEN delivery_option_id IS NOT NULL THEN 'slot'
            WHEN location_key IS NOT NULL THEN 'location'
            ELSE 'listing'
        END
    ) STORED,
    availability availability NOT NULL DEFAULT 'unknown',
    price_pence pence,
    offers jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(offers) = 'array'),
    FOREIGN KEY (storefront_code, sku) REFERENCES products (storefront_code, sku),
    FOREIGN KEY (delivery_option_id, storefront_code, location_key)
        REFERENCES delivery_options (id, storefront_code, location_key),
    UNIQUE (id, storefront_code, sku),
    CHECK (delivery_option_id IS NULL OR location_key IS NOT NULL)
);

CREATE INDEX product_observations_scope_idx
    ON product_observations (storefront_code, sku, location_key, delivery_option_id, observed_at DESC, id DESC);

CREATE VIEW latest_product_observations AS
SELECT DISTINCT ON (storefront_code, sku, location_key, delivery_option_id)
    id, storefront_code, sku, observed_at, source, source_url, location_key, delivery_option_id,
    scope, availability, price_pence, offers
FROM product_observations
ORDER BY storefront_code, sku, location_key, delivery_option_id, observed_at DESC, id DESC;

-- A scenario holds the baskets for one pairing of storefronts for a week.
CREATE TABLE basket_scenarios (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    week_start date NOT NULL REFERENCES weekly_plans (week_start),
    created_at timestamptz NOT NULL DEFAULT now(),
    selected boolean NOT NULL DEFAULT false,
    UNIQUE (id, week_start)
);

CREATE UNIQUE INDEX basket_scenarios_one_selection_per_week_idx
    ON basket_scenarios (week_start) WHERE selected;

CREATE TABLE baskets (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    scenario_id bigint NOT NULL,
    week_start date NOT NULL,
    slot_number smallint NOT NULL,
    storefront_code text NOT NULL REFERENCES storefronts (code),
    delivery_option_id bigint,
    delivery_fee_pence pence,
    small_order_fee_pence pence,
    minimum_order_pence pence,
    UNIQUE (scenario_id, slot_number),
    UNIQUE (id, storefront_code),
    FOREIGN KEY (scenario_id, week_start) REFERENCES basket_scenarios (id, week_start),
    FOREIGN KEY (week_start, slot_number) REFERENCES delivery_slots (week_start, slot_number),
    FOREIGN KEY (delivery_option_id, week_start, slot_number, storefront_code)
        REFERENCES delivery_options (id, week_start, slot_number, storefront_code)
);

CREATE TABLE basket_requirements (
    basket_id bigint REFERENCES baskets (id),
    ingredient_code text REFERENCES ingredients (code),
    needed_amount quantity NOT NULL CHECK (needed_amount > 0),
    from_pantry quantity NOT NULL DEFAULT 0,
    from_previous_delivery quantity NOT NULL DEFAULT 0,
    PRIMARY KEY (basket_id, ingredient_code),
    CHECK (from_pantry + from_previous_delivery <= needed_amount)
);

CREATE TABLE basket_items (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    basket_id bigint NOT NULL,
    storefront_code text NOT NULL,
    sku text NOT NULL,
    -- A null ingredient denotes an extra grocery item outside the recipes.
    ingredient_code text,
    usable_amount_per_pack quantity CHECK (usable_amount_per_pack > 0),
    packs integer NOT NULL CHECK (packs > 0),
    price_observation_id bigint,
    pack_price_pence pence,
    discount_pence pence NOT NULL DEFAULT 0,
    FOREIGN KEY (basket_id, storefront_code) REFERENCES baskets (id, storefront_code),
    FOREIGN KEY (storefront_code, sku) REFERENCES products (storefront_code, sku),
    FOREIGN KEY (basket_id, ingredient_code) REFERENCES basket_requirements (basket_id, ingredient_code),
    FOREIGN KEY (ingredient_code, storefront_code, sku)
        REFERENCES ingredient_products (ingredient_code, storefront_code, sku),
    FOREIGN KEY (price_observation_id, storefront_code, sku) REFERENCES product_observations (id, storefront_code, sku),
    CHECK ((ingredient_code IS NULL) = (usable_amount_per_pack IS NULL)),
    CHECK (discount_pence = 0 OR (pack_price_pence IS NOT NULL AND discount_pence <= pack_price_pence::bigint * packs))
);

CREATE INDEX basket_items_ingredient_idx ON basket_items (basket_id, ingredient_code);

CREATE VIEW basket_coverage AS
SELECT requirement.*,
    coalesce(purchases.amount, 0) AS purchased_amount,
    greatest(requirement.needed_amount - requirement.from_pantry - requirement.from_previous_delivery
        - coalesce(purchases.amount, 0), 0) AS missing_amount
FROM basket_requirements AS requirement
LEFT JOIN (
    SELECT basket_id, ingredient_code, sum(usable_amount_per_pack * packs) AS amount
    FROM basket_items
    WHERE ingredient_code IS NOT NULL
    GROUP BY basket_id, ingredient_code
) AS purchases USING (basket_id, ingredient_code);

CREATE VIEW basket_totals AS
WITH item_prices AS (
    SELECT basket_id,
        CASE WHEN count(*) = count(pack_price_pence)
            THEN sum(pack_price_pence::bigint * packs - discount_pence)
        END AS grocery_subtotal_pence
    FROM basket_items
    GROUP BY basket_id
),
subtotals AS (
    SELECT basket.*,
        CASE WHEN item_prices.basket_id IS NULL THEN 0 ELSE item_prices.grocery_subtotal_pence END AS grocery_subtotal_pence
    FROM baskets AS basket
    LEFT JOIN item_prices ON item_prices.basket_id = basket.id
)
SELECT id AS basket_id, scenario_id, week_start, slot_number, storefront_code,
    grocery_subtotal_pence, delivery_fee_pence, small_order_fee_pence,
    CASE WHEN minimum_order_pence IS NOT NULL AND grocery_subtotal_pence IS NOT NULL
        THEN greatest(minimum_order_pence - grocery_subtotal_pence, 0)
    END AS minimum_order_gap_pence,
    grocery_subtotal_pence + delivery_fee_pence + small_order_fee_pence AS total_pence
FROM subtotals;

INSERT INTO retailers (code, name) VALUES
    ('ocado', 'Ocado'), ('tesco', 'Tesco'), ('waitrose', 'Waitrose'), ('amazon', 'Amazon');

INSERT INTO storefronts (code, retailer_code, name, home_url) VALUES
    ('ocado', 'ocado', 'Ocado', 'https://www.ocado.com/'),
    ('tesco', 'tesco', 'Tesco', 'https://www.tesco.com/groceries/'),
    ('waitrose', 'waitrose', 'Waitrose', 'https://www.waitrose.com/ecom/shop/browse/groceries'),
    ('amazon-fresh', 'amazon', 'Amazon Fresh', 'https://www.amazon.co.uk/groceries'),
    ('morrisons-on-amazon', 'amazon', 'Morrisons on Amazon', 'https://www.amazon.co.uk/groceries');
