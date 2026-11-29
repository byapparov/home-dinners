import { deepEqual, equal } from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import pg from 'pg';
import { databaseUrl } from '../db/catalogue.mjs';
import { importHousehold, loadHousehold, saveHousehold, validState } from '../db/household.mjs';
import { createApp, databaseStore } from '../server.mjs';

const plan = {
  weeks: { '2026-11-30': { revision: 0, meals: ['lemon-chicken', 'paprika-salmon', 'chicken-souvlaki-pitta', 'classic-kimchi-jjigae'], days: [0, 3] } },
  pantry: { oil: 140, salt: 100 },
  exampleIds: ['oil'],
};

// Runs against the local Compose database inside a transaction that is always rolled back.
async function household(t) {
  const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 2000 });
  try {
    await client.connect();
    await client.query("SELECT 1 FROM home_cooking.schema_migrations WHERE version = '004_household_state'");
  } catch (error) {
    await client.end().catch(() => {});
    t.skip(`Postgres with migration 004 is not available: ${error.message}`);
    return null;
  }
  await client.query('BEGIN');
  await client.query('DELETE FROM home_cooking.household_state');
  t.after(async () => { await client.query('ROLLBACK'); await client.end(); });
  return client;
}

test('the database keeps one household plan and refuses saves from an older copy', async t => {
  const db = await household(t);
  if (!db) return;
  deepEqual(await loadHousehold(db), { version: 0, state: null });
  deepEqual(await saveHousehold(db, 0, plan), { version: 1 });
  deepEqual(await saveHousehold(db, 0, plan), { conflict: { version: 1, state: plan } });

  const newer = { ...plan, pantry: { oil: 70 } };
  deepEqual(await saveHousehold(db, 1, newer), { version: 2 });
  deepEqual(await saveHousehold(db, 1, plan), { conflict: { version: 2, state: newer } });
  deepEqual(await loadHousehold(db), { version: 2, state: newer });
});

test('importing the earlier household file keeps its version and does not overwrite by accident', async t => {
  const db = await household(t);
  if (!db) return;
  equal(await importHousehold(db, { version: 15, state: plan }), true);
  equal(await importHousehold(db, { version: 3, state: { ...plan, pantry: {} } }), false);
  deepEqual(await loadHousehold(db), { version: 15, state: plan });
  equal(await importHousehold(db, { version: 16, state: { ...plan, pantry: {} } }, { replace: true }), true);
  equal((await loadHousehold(db)).version, 16);
});

test('the planner serves and saves the household plan through the database', async t => {
  const db = await household(t);
  if (!db) return;
  const server = createApp({ token: null, store: databaseStore(() => db) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const put = body => fetch(`${origin}/api/state`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  equal((await put({ version: 0, state: plan })).status, 200);
  deepEqual(await (await fetch(`${origin}/api/state`)).json(), { version: 1, state: plan });
  const stale = await put({ version: 0, state: { ...plan, pantry: {} } });
  equal(stale.status, 409);
  deepEqual(await stale.json(), { version: 1, state: plan });
});

test('an unreachable database answers 503 so browsers keep their own copy', async t => {
  const broken = { load: () => Promise.reject(new Error('down')), save: () => Promise.reject(new Error('down')) };
  const server = createApp({ token: null, store: broken });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  t.mock.method(console, 'error', () => {});
  equal((await fetch(`${origin}/api/state`)).status, 503);
  const saved = await fetch(`${origin}/api/state`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 0, state: plan }) });
  equal(saved.status, 503);
});

test('quality preferences are optional in the household plan and must be lists of mark codes', () => {
  equal(validState(plan), true);
  equal(validState({ ...plan, markPreferences: { '*': ['organic'], chicken: [] } }), true);
  equal(validState({ ...plan, markPreferences: { '*': 'organic' } }), false);
  equal(validState({ ...plan, markPreferences: { chicken: [3] } }), false);
  equal(validState({ ...plan, markPreferences: ['organic'] }), false);
});
