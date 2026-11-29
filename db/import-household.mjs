// Moves the household plan from the earlier file store into Postgres. Leaves an existing database copy
// alone unless --replace is given.
// Usage: npm run db:import-household -- data/household.json [--replace]
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { databaseUrl } from './catalogue.mjs';
import { importHousehold } from './household.mjs';

const args = process.argv.slice(2);
const replace = args.includes('--replace');
const [path] = args.filter(arg => arg !== '--replace');
if (!path) {
  console.error('Name the household file, for example: npm run db:import-household -- data/household.json');
  process.exit(2);
}

const file = JSON.parse(await readFile(path, 'utf8'));
const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
await client.connect();
try {
  if (await importHousehold(client, file, { replace })) {
    console.log(`${path}: household plan imported at version ${file.version}.`);
  } else {
    console.log('The database already has a household plan. Nothing changed. Add --replace to overwrite it.');
  }
} finally {
  await client.end();
}
