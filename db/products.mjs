// Imports retailer products seen on a retailer's site: pack, price, guaranteed shelf life and,
// optionally, the planner ingredient each pack supplies.
//
// File shape:
// { "storefront": "ocado", "observedAt": "2026-11-28T20:40:00Z", "source": "retailer_session",
//   "products": [{ "sku": "57453011", "name": "...", "brand": "Ocado", "url": "https://...",
//     "pack": { "amount": 650, "unit": "g" }, "pricePence": 495, "life": "4d+",
//     "marks": ["british"], "ingredient": "chicken", "usablePerPack": 650, "note": "optional, not stored" }] }
//
// "marks" lists the product's quality marks by code (see qualityMarks in public/catalogue.mjs). Give
// only marks the retailer states for the product. M&S-branded products also get the "ms" range mark.

const lifeUnits = { d: 1, w: 7, m: 30, y: 365 };
const sources = ['retailer_listing', 'retailer_session', 'retailer_feed', 'manual'];
const units = ['g', 'ml', 'each'];

export function lifeDays(label) {
  const match = /^([1-9][0-9]*)([dwmy])\+?$/.exec(label ?? '');
  return match ? Number(match[1]) * lifeUnits[match[2]] : null;
}

// The marks a file gives, plus the range mark that follows from the brand.
export function productMarks(product) {
  const marks = new Set(product.marks ?? []);
  if (product.brand === 'M&S') marks.add('ms');
  return [...marks];
}

const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;

export function importProblems(file) {
  const problems = [];
  if (typeof file?.storefront !== 'string') problems.push('storefront is missing');
  if (Number.isNaN(Date.parse(file?.observedAt))) problems.push('observedAt is not a date');
  if (!sources.includes(file?.source)) problems.push(`source must be one of ${sources.join(', ')}`);
  if (!Array.isArray(file?.products) || !file.products.length) problems.push('products is empty');
  for (const [index, product] of (file?.products ?? []).entries()) {
    const label = `products[${index}] ${product?.name ?? ''}`.trim();
    if (typeof product?.sku !== 'string' || !product.sku.trim()) problems.push(`${label}: sku is missing`);
    if (typeof product?.name !== 'string' || !product.name.trim()) problems.push(`${label}: name is missing`);
    if (typeof product?.url !== 'string' || !product.url.startsWith('https://')) problems.push(`${label}: url must use https`);
    if (!positive(product?.pack?.amount) || !units.includes(product?.pack?.unit)) problems.push(`${label}: pack needs an amount and g, ml or each`);
    if (product?.pricePence !== null && !(Number.isInteger(product?.pricePence) && product.pricePence >= 0)) {
      problems.push(`${label}: pricePence must be whole pence or null`);
    }
    if (product?.life != null && lifeDays(product.life) === null) problems.push(`${label}: life must look like 4d+, 1w+ or 2m+`);
    if (product?.ingredient != null && !positive(product?.usablePerPack)) problems.push(`${label}: usablePerPack is needed with an ingredient`);
    if (product?.marks != null && !(Array.isArray(product.marks) && product.marks.every(mark => typeof mark === 'string'))) {
      problems.push(`${label}: marks must be a list of mark codes`);
    }
  }
  return problems;
}

export async function importProducts(client, file) {
  const problems = importProblems(file);
  if (problems.length) throw new Error(`The import file is not valid:\n- ${problems.join('\n- ')}`);
  const summary = { products: 0, observations: 0, links: 0 };
  const known = new Set((await client.query('SELECT code FROM home_cooking.quality_marks')).rows.map(row => row.code));
  for (const product of file.products) {
    const marks = productMarks(product);
    const unknown = marks.filter(mark => !known.has(mark));
    if (unknown.length) throw new Error(`${product.name}: unknown quality mark ${unknown.join(', ')}. Run npm run db:seed to load the list.`);
    if (product.ingredient != null) {
      const known = await client.query('SELECT unit FROM home_cooking.ingredients WHERE code = $1', [product.ingredient]);
      if (!known.rowCount) throw new Error(`${product.name}: ingredient ${product.ingredient} is not in the catalogue`);
    }
    await client.query(`
      INSERT INTO home_cooking.products (storefront_code, sku, name, brand, pack_amount, pack_unit, product_url)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (storefront_code, sku) DO UPDATE SET name = excluded.name, brand = excluded.brand,
        pack_amount = excluded.pack_amount, pack_unit = excluded.pack_unit, product_url = excluded.product_url`,
    [file.storefront, product.sku, product.name, product.brand ?? null, product.pack.amount, product.pack.unit, product.url]);
    // The file describes the product as it is now, so its marks replace any earlier ones.
    await client.query('DELETE FROM home_cooking.product_quality_marks WHERE storefront_code = $1 AND sku = $2 AND NOT (mark_code = ANY($3))',
      [file.storefront, product.sku, marks]);
    await client.query(`
      INSERT INTO home_cooking.product_quality_marks (storefront_code, sku, mark_code)
      SELECT $1, $2, unnest($3::text[]) ON CONFLICT DO NOTHING`, [file.storefront, product.sku, marks]);
    summary.products += 1;

    const recorded = await client.query(`
      SELECT 1 FROM home_cooking.product_observations
      WHERE storefront_code = $1 AND sku = $2 AND observed_at = $3 AND source = $4 AND location_key IS NULL`,
    [file.storefront, product.sku, file.observedAt, file.source]);
    if (!recorded.rowCount) {
      await client.query(`
        INSERT INTO home_cooking.product_observations
          (storefront_code, sku, observed_at, source, source_url, availability, price_pence, life_label, life_days)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [file.storefront, product.sku, file.observedAt, file.source, product.url,
        product.pricePence === null ? 'unknown' : 'available', product.pricePence, product.life ?? null, lifeDays(product.life)]);
      summary.observations += 1;
    }

    if (product.ingredient != null) {
      await client.query(`
        INSERT INTO home_cooking.ingredient_products (ingredient_code, storefront_code, sku, usable_amount_per_pack)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (ingredient_code, storefront_code, sku) DO UPDATE SET usable_amount_per_pack = excluded.usable_amount_per_pack`,
      [product.ingredient, file.storefront, product.sku, product.usablePerPack]);
      summary.links += 1;
    }
  }
  return summary;
}
