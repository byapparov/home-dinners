SET LOCAL search_path = home_cooking, pg_catalog;

-- Quality marks come from one fixed list, each of one kind. See GLOSSARY.md.
CREATE TYPE mark_kind AS ENUM ('range', 'certification', 'welfare', 'origin', 'dietary');

CREATE TABLE quality_marks (
    code text PRIMARY KEY CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    kind mark_kind NOT NULL,
    name text NOT NULL CHECK (btrim(name) <> ''),
    position smallint CHECK (position >= 0)
);

-- The marks a product carries. Imports name them explicitly; nothing is guessed from product names.
CREATE TABLE product_quality_marks (
    storefront_code text,
    sku text,
    mark_code text REFERENCES quality_marks (code),
    PRIMARY KEY (storefront_code, sku, mark_code),
    FOREIGN KEY (storefront_code, sku) REFERENCES products (storefront_code, sku)
);

CREATE INDEX product_quality_marks_mark_idx ON product_quality_marks (mark_code);

-- The only tag in use was 'premium', which meant the M&S range. The seed adds the rest of the list.
INSERT INTO quality_marks (code, kind, name, position) VALUES ('ms', 'range', 'M&S', 0);
INSERT INTO product_quality_marks (storefront_code, sku, mark_code)
SELECT storefront_code, sku, 'ms' FROM products WHERE 'premium' = ANY (quality_tags);

ALTER TABLE products DROP COLUMN quality_tags;
