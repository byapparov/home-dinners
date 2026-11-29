SET LOCAL search_path = home_cooking, pg_catalog;

-- A retailer's guaranteed minimum shelf life when the listing was seen, such as Ocado's "Life 4d+".
-- Days exclude the delivery day; week and month labels convert to 7 and 30 days.
ALTER TABLE product_observations
    ADD COLUMN life_label text CHECK (life_label ~ '^[1-9][0-9]*[dwmy]\+?$'),
    ADD COLUMN life_days smallint CHECK (life_days > 0),
    ADD CONSTRAINT product_observations_life_complete CHECK ((life_label IS NULL) = (life_days IS NULL));

CREATE OR REPLACE VIEW latest_product_observations AS
SELECT DISTINCT ON (storefront_code, sku, location_key, delivery_option_id)
    id, storefront_code, sku, observed_at, source, source_url, location_key, delivery_option_id,
    scope, availability, price_pence, offers, life_label, life_days
FROM product_observations
ORDER BY storefront_code, sku, location_key, delivery_option_id, observed_at DESC, id DESC;

-- Seeding replaces only the pack links it created, so imported retailer products survive a reseed.
ALTER TABLE ingredient_products
    ADD COLUMN seeded boolean NOT NULL DEFAULT false;

UPDATE ingredient_products SET seeded = true;
