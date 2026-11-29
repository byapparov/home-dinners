// Imports one or more retailer product files, each in a single transaction. Safe to rerun.
// Usage: npm run db:import -- db/imports/ocado-2026-11-28.json
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { databaseUrl } from './catalogue.mjs';
import { importProducts } from './products.mjs';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Name at least one import file, for example: npm run db:import -- db/imports/ocado-2026-11-28.json');
  process.exit(2);
}

const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
await client.connect();
try {
  for (const path of files) {
    const file = JSON.parse(await readFile(path, 'utf8'));
    await client.query('BEGIN');
    try {
      const summary = await importProducts(client, file);
      await client.query('COMMIT');
      console.log(`${path}: ${summary.products} products, ${summary.observations} new observations, ${summary.links} ingredient links.`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
} finally {
  await client.end();
}
