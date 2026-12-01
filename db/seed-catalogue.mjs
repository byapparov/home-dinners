// Copies the bundled recipes, ingredients, packs and example prices into Postgres. Safe to rerun.
import pg from 'pg';
import { ingredients, qualityMarks, recipes } from '../public/catalogue.mjs';
import { databaseUrl, seedCatalogue } from './catalogue.mjs';

const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
await client.connect();
try {
  await client.query('BEGIN');
  const summary = await seedCatalogue(client, { ingredients, recipes, qualityMarks });
  await client.query('COMMIT');
  console.log(`Seeded ${summary.recipes} recipes, ${summary.ingredients} ingredients and ${summary.products} retailer packs `
    + `(${summary.prices} new prices).`);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  await client.end();
}
