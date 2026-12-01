import { deepEqual, equal } from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { databaseUrl, productSku, readCatalogue, seedCatalogue } from '../db/catalogue.mjs';
import { ingredients, qualityMarks, recipes } from '../public/catalogue.mjs';

test('product pages keep the retailer number and search links get a stable catalogue SKU', () => {
  equal(productSku('https://www.ocado.com/products/m-s-british-chicken-breast-fillets/682966011', 'chicken', 1), '682966011');
  equal(productSku('https://www.tesco.com/shop/en-GB/products/294007923', 'chicken', 1), '294007923');
  equal(productSku('https://www.ocado.com/search?q=Lemon', 'lemon', 0), 'catalogue-lemon-0');
});

// Runs against the local Compose database inside a transaction that is always rolled back.
test('the seeded database serves exactly the bundled catalogue, and reseeding adds nothing', async t => {
  const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.query("SELECT 1 FROM home_cooking.schema_migrations WHERE version = '005_quality_marks'");
  } catch (error) {
    await client.end().catch(() => {});
    t.skip(`Postgres with migration 005 is not available: ${error.message}`);
    return;
  }
  try {
    await client.query('BEGIN');
    // Compare the seed alone: set aside retailer imports for this rolled-back transaction.
    await client.query('DELETE FROM home_cooking.ingredient_products WHERE NOT seeded');
    await seedCatalogue(client, { ingredients, recipes, qualityMarks });
    const stored = await readCatalogue(client);
    deepEqual(stored.recipes.map(recipe => recipe.id), recipes.map(recipe => recipe.id));
    deepEqual(Object.keys(stored.ingredients), Object.keys(ingredients));
    deepEqual(stored, { ingredients, recipes, qualityMarks });

    const count = async () => (await client.query('SELECT count(*)::int AS n FROM home_cooking.product_observations')).rows[0].n;
    const before = await count();
    const again = await seedCatalogue(client, { ingredients, recipes, qualityMarks });
    equal(again.prices, 0);
    equal(await count(), before);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
