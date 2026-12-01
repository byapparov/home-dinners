import { deepEqual, equal, match, ok, rejects } from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { databaseUrl, readCatalogue, seedCatalogue } from '../db/catalogue.mjs';
import { importProblems, importProducts, lifeDays } from '../db/products.mjs';
import { ingredients, qualityMarks, recipes } from '../public/catalogue.mjs';

const trolley = JSON.parse(await readFile(new URL('../db/imports/ocado-2026-11-28.json', import.meta.url), 'utf8'));

test('Ocado LIFE labels convert to minimum days', () => {
  deepEqual(['2d+', '4d+', '1w+', '2w+', '1m+', '6m+', '1y+', '0d+', 'soon', null].map(lifeDays), [2, 4, 7, 14, 30, 180, 365, null, null, null]);
});

test('import files are checked before anything is written', () => {
  deepEqual(importProblems(trolley), []);
  const broken = structuredClone(trolley);
  broken.products[0].life = 'fresh';
  broken.products[1].pricePence = 0.7;
  delete broken.products[2].usablePerPack;
  const problems = importProblems(broken);
  equal(problems.length, 3);
  match(problems.join('\n'), /life must look like/);
  match(problems.join('\n'), /whole pence/);
  match(problems.join('\n'), /usablePerPack/);
});

// Runs against the local Compose database inside a transaction that is always rolled back.
test('imported Ocado packs reach the planner with their LIFE and survive reseeding', async t => {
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
    // Start from a seeded catalogue without earlier imports; the transaction is rolled back.
    await client.query('DELETE FROM home_cooking.ingredient_products WHERE NOT seeded');
    await client.query("DELETE FROM home_cooking.product_observations WHERE source <> 'manual'");
    await seedCatalogue(client, { ingredients, recipes, qualityMarks });
    const first = await importProducts(client, trolley);
    deepEqual(first, { products: 22, observations: 22, links: 22 });

    const stored = await readCatalogue(client);
    // Real Ocado packs replace the example Ocado packs; Tesco keeps its examples until it has real ones.
    const chicken = stored.ingredients.chicken.offers.ocado;
    equal(chicken.length, 1);
    const [imported] = chicken;
    equal(imported.id, 'ocado-0');
    ok(imported.url.endsWith('/57453011'));
    deepEqual(stored.ingredients.chicken.offers.tesco, ingredients.chicken.offers.tesco);
    deepEqual(stored.ingredients.peppers, ingredients.peppers);
    deepEqual({ title: imported.title, size: imported.size, price: imported.price, life: imported.life, lifeDays: imported.lifeDays, marks: imported.marks },
      { title: 'Ocado British Chicken Breast Fillets', size: 650, price: 495, life: '4d+', lifeDays: 4, marks: ['british'] });
    const onions = stored.ingredients.springOnions.offers.ocado.find(offer => offer.url.endsWith('/517974011'));
    deepEqual({ size: onions.size, lifeDays: onions.lifeDays, marks: onions.marks }, { size: 100, lifeDays: 2, marks: ['ms'] });
    const lentils = stored.ingredients.greenLentils.offers.ocado.find(offer => offer.url.endsWith('/458990011'));
    equal(lentils.size, 1);
    equal(lentils.life, undefined);

    deepEqual(await importProducts(client, trolley), { products: 22, observations: 0, links: 22 });
    await seedCatalogue(client, { ingredients, recipes, qualityMarks });
    deepEqual(await readCatalogue(client), stored);

    const unknown = structuredClone(trolley);
    unknown.products = [{ ...unknown.products[0], ingredient: 'dragonfruit' }];
    await rejects(importProducts(client, unknown), /dragonfruit is not in the catalogue/);

    // A later file describes the product as it is now: its marks replace the earlier ones.
    const relabelled = structuredClone(trolley);
    relabelled.products = [{ ...relabelled.products.find(product => product.sku === '57453011'), marks: ['british', 'rspca-assured'] }];
    await importProducts(client, relabelled);
    const marked = (await readCatalogue(client)).ingredients.chicken.offers.ocado[0];
    deepEqual(marked.marks, ['rspca-assured', 'british']);
    const misspelt = structuredClone(relabelled);
    misspelt.products[0].marks = ['Organic'];
    await rejects(importProducts(client, misspelt), /unknown quality mark Organic/);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
