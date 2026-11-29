\set ON_ERROR_STOP on

BEGIN;
SET LOCAL search_path = home_cooking, pg_catalog;

-- Explicit fixture identities keep real identity sequences untouched.
DO $smoke$
DECLARE
    week constant date := DATE '2099-06-29';
    first_basket constant bigint := -101;
    second_basket constant bigint := -102;
    ocado_option constant bigint := -201;
    tesco_option constant bigint := -202;
    plan_scenario constant bigint := -301;
    comparison_scenario constant bigint := -302;
    oat_listing constant bigint := -401;
    oat_location constant bigint := -402;
    oat_slot constant bigint := -403;
    earlier constant timestamptz := '2099-06-21 08:00:00+01';
    later constant timestamptz := '2099-06-21 10:00:00+01';
BEGIN
    INSERT INTO ingredients (code, name, unit, can_carry_between_deliveries)
    VALUES ('smoke-oats', 'Oats', 'g', true), ('smoke-herbs', 'Herbs', 'g', false);
    INSERT INTO pantry_stock (ingredient_code, amount) VALUES ('smoke-oats', 170), ('smoke-herbs', 5);

    INSERT INTO products (storefront_code, sku, name, pack_amount, pack_unit, product_url) VALUES
        ('ocado', 'smoke-oats', 'Ocado Oats', 250, 'g', 'https://www.ocado.com/'),
        ('ocado', 'smoke-extra', 'Ocado Butter', 1, 'each', 'https://www.ocado.com/'),
        ('tesco', 'smoke-oats', 'Tesco Oats', 500, 'g', 'https://www.tesco.com/'),
        ('amazon-fresh', 'smoke-oats', 'Amazon Fresh Oats', 250, 'g', 'https://www.amazon.co.uk/'),
        ('morrisons-on-amazon', 'smoke-oats', 'Morrisons Oats', 250, 'g', 'https://www.amazon.co.uk/');
    INSERT INTO ingredient_products (ingredient_code, storefront_code, sku, usable_amount_per_pack) VALUES
        ('smoke-oats', 'ocado', 'smoke-oats', 250), ('smoke-oats', 'tesco', 'smoke-oats', 500);

    INSERT INTO weekly_plans (week_start) VALUES (week);
    INSERT INTO delivery_slots (week_start, slot_number, planned_on) VALUES (week, 1, week), (week, 2, week + 3);
    INSERT INTO delivery_options (id, week_start, slot_number, storefront_code, location_key, starts_at, ends_at, observed_at)
        OVERRIDING SYSTEM VALUE VALUES
        (ocado_option, week, 1, 'ocado', 'smoke-location', '2099-06-29 09:00:00+01', '2099-06-29 10:00:00+01', later),
        (tesco_option, week, 2, 'tesco', 'smoke-location', '2099-07-02 09:00:00+01', '2099-07-02 10:00:00+01', later);

    INSERT INTO product_observations (id, storefront_code, sku, observed_at, source, location_key, delivery_option_id, availability, price_pence)
        OVERRIDING SYSTEM VALUE VALUES
        (oat_listing, 'ocado', 'smoke-oats', later, 'retailer_listing', NULL, NULL, 'unknown', NULL),
        (-410, 'ocado', 'smoke-oats', earlier, 'retailer_listing', NULL, NULL, 'available', 315),
        (-408, 'ocado', 'smoke-oats', later, 'retailer_session', 'smoke-location', NULL, 'available', 275),
        (oat_location, 'ocado', 'smoke-oats', later, 'retailer_session', 'smoke-location', NULL, 'unknown', 280),
        (oat_slot, 'ocado', 'smoke-oats', earlier, 'retailer_session', 'smoke-location', ocado_option, 'available', 299),
        (-411, 'amazon-fresh', 'smoke-oats', later, 'retailer_listing', NULL, NULL, 'available', 210),
        (-412, 'morrisons-on-amazon', 'smoke-oats', later, 'retailer_listing', NULL, NULL, 'unavailable', 240);

    IF (SELECT array_agg(id ORDER BY scope) FROM latest_product_observations WHERE storefront_code = 'ocado' AND sku = 'smoke-oats')
        IS DISTINCT FROM ARRAY[oat_listing, oat_location, oat_slot] THEN
        RAISE EXCEPTION 'latest observations must order by timestamp and ID within each scope';
    END IF;
    IF NOT EXISTS (SELECT FROM latest_product_observations WHERE id = oat_listing AND scope = 'listing' AND availability = 'unknown' AND price_pence IS NULL)
        OR NOT EXISTS (SELECT FROM latest_product_observations WHERE id = oat_location AND scope = 'location' AND availability = 'unknown' AND price_pence = 280)
        OR NOT EXISTS (SELECT FROM latest_product_observations WHERE id = oat_slot AND scope = 'slot' AND availability = 'available' AND price_pence = 299) THEN
        RAISE EXCEPTION 'each observation scope must preserve its own price and availability';
    END IF;
    IF NOT EXISTS (SELECT FROM latest_product_observations JOIN storefronts ON code = storefront_code
            WHERE sku = 'smoke-oats' AND retailer_code = 'amazon' AND storefront_code = 'amazon-fresh' AND price_pence = 210 AND availability = 'available')
        OR NOT EXISTS (SELECT FROM latest_product_observations JOIN storefronts ON code = storefront_code
            WHERE sku = 'smoke-oats' AND retailer_code = 'amazon' AND storefront_code = 'morrisons-on-amazon' AND price_pence = 240 AND availability = 'unavailable') THEN
        RAISE EXCEPTION 'Amazon storefront prices and availability must remain independent';
    END IF;

    INSERT INTO basket_scenarios (id, week_start, selected) OVERRIDING SYSTEM VALUE
    VALUES (plan_scenario, week, true), (comparison_scenario, week, false);
    INSERT INTO baskets (id, scenario_id, week_start, slot_number, storefront_code, delivery_option_id, delivery_fee_pence, small_order_fee_pence, minimum_order_pence)
        OVERRIDING SYSTEM VALUE VALUES
        (first_basket, plan_scenario, week, 1, 'ocado', ocado_option, 395, 100, 4000),
        (second_basket, plan_scenario, week, 2, 'tesco', tesco_option, 350, 500, 0),
        (-103, comparison_scenario, week, 1, 'tesco', NULL, 0, 0, 0);

    BEGIN
        INSERT INTO baskets (id, scenario_id, week_start, slot_number, storefront_code) OVERRIDING SYSTEM VALUE
        VALUES (-104, plan_scenario, week, 1, 'tesco');
        RAISE EXCEPTION 'a scenario accepted a second basket for one delivery';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO baskets (id, scenario_id, week_start, slot_number, storefront_code, delivery_option_id) OVERRIDING SYSTEM VALUE
        VALUES (-104, comparison_scenario, week, 2, 'ocado', tesco_option);
        RAISE EXCEPTION 'a basket accepted a delivery option from another storefront';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO baskets (id, scenario_id, week_start, slot_number, storefront_code, delivery_option_id) OVERRIDING SYSTEM VALUE
        VALUES (-104, comparison_scenario, week, 2, 'ocado', ocado_option);
        RAISE EXCEPTION 'a basket accepted a delivery option from another planned slot';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO product_observations (id, storefront_code, sku, observed_at, source, location_key, delivery_option_id)
            OVERRIDING SYSTEM VALUE VALUES (-413, 'ocado', 'smoke-oats', later, 'retailer_session', 'other-location', ocado_option);
        RAISE EXCEPTION 'an observation accepted a delivery option from another location';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    INSERT INTO basket_requirements (basket_id, ingredient_code, needed_amount, from_pantry, from_previous_delivery) VALUES
        (first_basket, 'smoke-oats', 370, 120, 0), (second_basket, 'smoke-oats', 810, 50, 250),
        (second_basket, 'smoke-herbs', 20, 5, 0);
    INSERT INTO basket_items (id, basket_id, storefront_code, sku, ingredient_code, usable_amount_per_pack, packs, price_observation_id, pack_price_pence, discount_pence)
        OVERRIDING SYSTEM VALUE VALUES
        (-501, first_basket, 'ocado', 'smoke-oats', 'smoke-oats', 250, 2, oat_slot, 299, 50),
        (-502, first_basket, 'ocado', 'smoke-extra', NULL, NULL, 1, NULL, 199, 0),
        (-503, second_basket, 'tesco', 'smoke-oats', 'smoke-oats', 500, 1, NULL, NULL, 0);

    BEGIN
        INSERT INTO basket_items (id, basket_id, storefront_code, sku, packs) OVERRIDING SYSTEM VALUE
        VALUES (-504, first_basket, 'tesco', 'smoke-oats', 1);
        RAISE EXCEPTION 'a basket accepted a product from another storefront';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO basket_items (id, basket_id, storefront_code, sku, packs, price_observation_id) OVERRIDING SYSTEM VALUE
        VALUES (-504, second_basket, 'tesco', 'smoke-oats', 1, oat_slot);
        RAISE EXCEPTION 'a basket item accepted a price observation from another storefront';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;
    BEGIN
        UPDATE basket_requirements SET from_pantry = 811 WHERE basket_id = second_basket AND ingredient_code = 'smoke-oats';
        RAISE EXCEPTION 'a basket requirement accepted coverage beyond demand';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE pantry_stock SET amount = 'NaN' WHERE ingredient_code = 'smoke-oats';
        RAISE EXCEPTION 'a pantry accepted a non-finite quantity';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE basket_items SET packs = 0 WHERE id = -503;
        RAISE EXCEPTION 'a basket item accepted zero packs';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    IF NOT EXISTS (SELECT FROM basket_coverage WHERE basket_id = first_basket AND ingredient_code = 'smoke-oats'
            AND from_pantry = 120 AND from_previous_delivery = 0 AND purchased_amount = 500 AND missing_amount = 0)
        OR NOT EXISTS (SELECT FROM basket_coverage WHERE basket_id = second_basket AND ingredient_code = 'smoke-oats'
            AND from_pantry = 50 AND from_previous_delivery = 250 AND purchased_amount = 500 AND missing_amount = 10)
        OR NOT EXISTS (SELECT FROM basket_coverage WHERE basket_id = second_basket AND ingredient_code = 'smoke-herbs'
            AND purchased_amount = 0 AND missing_amount = 15) THEN
        RAISE EXCEPTION 'basket coverage must account for pantry, previous delivery, purchases and unmet demand';
    END IF;
    IF NOT EXISTS (SELECT FROM basket_totals WHERE basket_id = first_basket
            AND grocery_subtotal_pence = 747 AND minimum_order_gap_pence = 3253 AND total_pence = 1242)
        OR NOT EXISTS (SELECT FROM basket_totals WHERE basket_id = second_basket
            AND grocery_subtotal_pence IS NULL AND minimum_order_gap_pence IS NULL AND total_pence IS NULL)
        OR NOT EXISTS (SELECT FROM basket_totals WHERE basket_id = -103
            AND grocery_subtotal_pence = 0 AND minimum_order_gap_pence = 0 AND total_pence = 0) THEN
        RAISE EXCEPTION 'basket totals must distinguish known, unpriced and empty baskets';
    END IF;
END;
$smoke$;

ROLLBACK;
\echo PostgreSQL catalogue smoke checks passed.
