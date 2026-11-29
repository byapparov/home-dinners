// Moves the planner catalogue between its page shape and the home_cooking Postgres schema.
// Page shape: { ingredients: { code: { name, unit, aisle, carry, offers: { ocado: [...], tesco: [...] } } }, recipes: [...] }

export const pageStorefronts = ['ocado', 'tesco'];

export function databaseUrl(env = process.env) {
  if (env.HOME_COOKING_DATABASE_URL) return env.HOME_COOKING_DATABASE_URL;
  const password = encodeURIComponent(env.HOME_COOKING_DB_PASSWORD ?? 'home_cooking');
  return `postgres://home_cooking:${password}@127.0.0.1:${env.HOME_COOKING_DB_PORT ?? 54329}/home_cooking`;
}

// Product pages carry the retailer's product number; search links get a stable catalogue SKU instead.
export function productSku(url, ingredientCode, position) {
  const match = /^https:\/\/www\.(?:ocado|tesco)\.com\/(?:shop\/en-GB\/)?products\/(?:[^/?#]+\/)?(\d+)\/?(?:[?#].*)?$/.exec(url);
  return match ? match[1] : `catalogue-${ingredientCode}-${position}`;
}

export async function seedCatalogue(client, { ingredients, recipes, qualityMarks = {} }) {
  const summary = { ingredients: 0, products: 0, prices: 0, recipes: 0, marks: 0 };
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended('home-cooking:catalogue-seed', 0))");
  for (const [position, [code, mark]] of Object.entries(qualityMarks).entries()) {
    await client.query(`
      INSERT INTO home_cooking.quality_marks (code, kind, name, position) VALUES ($1, $2, $3, $4)
      ON CONFLICT (code) DO UPDATE SET kind = excluded.kind, name = excluded.name, position = excluded.position`,
    [code, mark.kind, mark.name, position]);
    summary.marks += 1;
  }
  // Clear the ordering first so reordering cannot collide with the unique positions.
  await client.query('UPDATE home_cooking.ingredients SET position = NULL');
  await client.query('UPDATE home_cooking.recipes SET sort_order = NULL');

  for (const [position, [code, ingredient]] of Object.entries(ingredients).entries()) {
    await client.query(`
      INSERT INTO home_cooking.ingredients (code, name, unit, can_carry_between_deliveries, aisle, position)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (code) DO UPDATE SET name = excluded.name, unit = excluded.unit,
        can_carry_between_deliveries = excluded.can_carry_between_deliveries, aisle = excluded.aisle, position = excluded.position`,
    [code, ingredient.name, ingredient.unit, ingredient.carry, ingredient.aisle, position]);
    summary.ingredients += 1;

    for (const [storefront, offers] of Object.entries(ingredient.offers)) {
      const skus = [];
      for (const [index, offer] of offers.entries()) {
        const sku = productSku(offer.url, code, index);
        skus.push(sku);
        await client.query(`
          INSERT INTO home_cooking.products (storefront_code, sku, name, pack_amount, pack_unit, product_url)
          VALUES ($1, $2, $3, $4, $5, $6)
          ON CONFLICT (storefront_code, sku) DO UPDATE SET name = excluded.name, pack_amount = excluded.pack_amount,
            pack_unit = excluded.pack_unit, product_url = excluded.product_url`,
        [storefront, sku, offer.title, offer.size, ingredient.unit, offer.url]);
        // Only adds marks: a product can also be imported, and the import's marks must survive a reseed.
        await client.query(`
          INSERT INTO home_cooking.product_quality_marks (storefront_code, sku, mark_code)
          SELECT $1, $2, unnest($3::text[]) ON CONFLICT DO NOTHING`, [storefront, sku, offer.marks ?? []]);
        await client.query(`
          INSERT INTO home_cooking.ingredient_products (ingredient_code, storefront_code, sku, usable_amount_per_pack, position, seeded)
          VALUES ($1, $2, $3, $4, $5, true)
          ON CONFLICT (ingredient_code, storefront_code, sku) DO UPDATE SET
            usable_amount_per_pack = excluded.usable_amount_per_pack, position = excluded.position, seeded = true`,
        [code, storefront, sku, offer.size, index]);
        // Record a price only when it differs from the latest listing price, so reseeding adds no history.
        const latest = await client.query(`
          SELECT price_pence FROM home_cooking.latest_product_observations
          WHERE storefront_code = $1 AND sku = $2 AND scope = 'listing'`, [storefront, sku]);
        if (latest.rows[0]?.price_pence !== offer.price) {
          await client.query(`
            INSERT INTO home_cooking.product_observations (storefront_code, sku, observed_at, source, source_url, price_pence)
            VALUES ($1, $2, now(), 'manual', $3, $4)`, [storefront, sku, offer.url, offer.price]);
          summary.prices += 1;
        }
        summary.products += 1;
      }
      await client.query(`
        DELETE FROM home_cooking.ingredient_products
        WHERE ingredient_code = $1 AND storefront_code = $2 AND seeded AND NOT (sku = ANY($3))`, [code, storefront, skus]);
    }
  }

  for (const [sortOrder, recipe] of recipes.entries()) {
    await client.query(`
      INSERT INTO home_cooking.recipes (code, name, servings, minutes, steps, sort_order, side, protein, photo, cuisine,
        country_code, origin_region, classic, fibre_note, prep_note, inspiration_name, inspiration_url)
      VALUES ($1, $2, 4, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
      ON CONFLICT (code) DO UPDATE SET name = excluded.name, minutes = excluded.minutes, steps = excluded.steps,
        sort_order = excluded.sort_order, side = excluded.side, protein = excluded.protein, photo = excluded.photo,
        cuisine = excluded.cuisine, country_code = excluded.country_code, origin_region = excluded.origin_region,
        classic = excluded.classic, fibre_note = excluded.fibre_note, prep_note = excluded.prep_note,
        inspiration_name = excluded.inspiration_name, inspiration_url = excluded.inspiration_url`,
    [recipe.id, recipe.name, recipe.minutes, recipe.steps, sortOrder, recipe.side, recipe.protein, recipe.photo ?? null,
      recipe.cuisine ?? null, recipe.country ?? null, recipe.originRegion ?? null, recipe.classic ?? false,
      recipe.fibre ?? null, recipe.prepNote ?? null, recipe.inspiration?.name ?? null, recipe.inspiration?.url ?? null]);
    const codes = Object.keys(recipe.needs);
    await client.query('DELETE FROM home_cooking.recipe_ingredients WHERE recipe_code = $1 AND NOT (ingredient_code = ANY($2))',
      [recipe.id, codes]);
    for (const [position, [code, amount]] of Object.entries(recipe.needs).entries()) {
      await client.query(`
        INSERT INTO home_cooking.recipe_ingredients (recipe_code, ingredient_code, amount, position)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (recipe_code, ingredient_code) DO UPDATE SET amount = excluded.amount, position = excluded.position`,
      [recipe.id, code, amount, position]);
    }
    summary.recipes += 1;
  }
  return summary;
}

export async function readCatalogue(db) {
  // One query at a time, so this works with a single client inside a transaction as well as a pool.
  const results = [];
  for (const sql of [`
      SELECT code, name, unit, aisle, can_carry_between_deliveries AS carry
      FROM home_cooking.ingredients ORDER BY position NULLS LAST, code`,
    `
      SELECT link.ingredient_code, link.storefront_code, link.usable_amount_per_pack AS size,
        product.name AS title, product.product_url AS url,
        ARRAY(SELECT mark.code FROM home_cooking.product_quality_marks AS carried
          JOIN home_cooking.quality_marks AS mark ON mark.code = carried.mark_code
          WHERE carried.storefront_code = link.storefront_code AND carried.sku = link.sku
          ORDER BY mark.position NULLS LAST, mark.code) AS marks,
        price.price_pence AS price, price.life_label AS life, price.life_days, price.source <> 'manual' AS observed
      FROM home_cooking.ingredient_products AS link
      JOIN home_cooking.products AS product USING (storefront_code, sku)
      JOIN home_cooking.latest_product_observations AS price
        ON price.storefront_code = link.storefront_code AND price.sku = link.sku AND price.scope = 'listing'
      WHERE price.price_pence IS NOT NULL
      ORDER BY link.ingredient_code, link.storefront_code, link.position NULLS LAST, link.sku`,
    `
      SELECT code, name, side, minutes, protein, photo, cuisine, country_code, origin_region, classic,
        fibre_note, prep_note, inspiration_name, inspiration_url, steps
      FROM home_cooking.recipes ORDER BY sort_order NULLS LAST, code`,
    `
      SELECT recipe_code, ingredient_code, amount
      FROM home_cooking.recipe_ingredients ORDER BY recipe_code, position NULLS LAST, ingredient_code`,
    `
      SELECT code, kind, name FROM home_cooking.quality_marks ORDER BY position NULLS LAST, code`]) {
    results.push(await db.query(sql));
  }
  const [ingredientRows, offerRows, recipeRows, needRows, markRows] = results;

  const ingredients = {};
  for (const row of ingredientRows.rows) {
    ingredients[row.code] = { name: row.name, unit: row.unit, aisle: row.aisle, carry: row.carry,
      offers: Object.fromEntries(pageStorefronts.map(code => [code, []])) };
  }
  const rowsByList = new Map();
  for (const row of offerRows.rows) {
    if (!ingredients[row.ingredient_code]?.offers[row.storefront_code]) continue;
    const key = `${row.ingredient_code}\n${row.storefront_code}`;
    rowsByList.set(key, [...rowsByList.get(key) ?? [], row]);
  }
  for (const rows of rowsByList.values()) {
    // Once a shop has packs priced from its own site, its example packs with illustrative prices are left out.
    const shown = rows.some(row => row.observed) ? rows.filter(row => row.observed) : rows;
    const { ingredient_code: code, storefront_code: storefront } = shown[0];
    ingredients[code].offers[storefront] = shown.map((row, index) => {
      const offer = { id: `${storefront}-${index}`, title: row.title, size: Number(row.size), price: row.price,
        url: row.url, marks: row.marks };
      if (row.life) Object.assign(offer, { life: row.life, lifeDays: row.life_days });
      return offer;
    });
  }

  const needs = {};
  for (const row of needRows.rows) (needs[row.recipe_code] ??= {})[row.ingredient_code] = Number(row.amount);
  const recipes = recipeRows.rows.map(row => {
    const recipe = { id: row.code, name: row.name, side: row.side, minutes: row.minutes, protein: row.protein };
    const optional = { photo: row.photo, cuisine: row.cuisine, country: row.country_code, originRegion: row.origin_region,
      classic: row.classic || null, fibre: row.fibre_note, prepNote: row.prep_note,
      inspiration: row.inspiration_name ? { name: row.inspiration_name, url: row.inspiration_url } : null };
    for (const [key, value] of Object.entries(optional)) if (value !== null) recipe[key] = value;
    return { ...recipe, needs: needs[row.code] ?? {}, steps: row.steps };
  });
  const qualityMarks = Object.fromEntries(markRows.rows.map(row => [row.code, { kind: row.kind, name: row.name }]));
  return { ingredients, recipes, qualityMarks };
}
