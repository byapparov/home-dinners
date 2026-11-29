import { deepEqual, equal, match } from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../server.mjs';

const plan = {
  weeks: { '2026-11-30': { revision: 0, meals: ['lemon-chicken', 'paprika-salmon', 'chicken-souvlaki-pitta', 'classic-kimchi-jjigae'], days: [0, 3] } },
  pantry: { oil: 140, salt: 100 },
  exampleIds: ['oil'],
};

async function start(t, stateFile) {
  const server = createApp({ token: null, stateFile });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

async function household(t) {
  const folder = await mkdtemp(join(tmpdir(), 'home-dinners-state-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  return join(folder, 'nested', 'household.json');
}

function put(origin, body, headers = {}) {
  return fetch(`${origin}/api/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('a new household starts empty and keeps the first saved plan on disk', async t => {
  const file = await household(t);
  const origin = await start(t, file);
  deepEqual(await (await fetch(`${origin}/api/state`)).json(), { version: 0, state: null });

  const saved = await put(origin, { version: 0, state: plan });
  equal(saved.status, 200);
  deepEqual(await saved.json(), { version: 1 });
  deepEqual(await (await fetch(`${origin}/api/state`)).json(), { version: 1, state: plan });
  deepEqual(JSON.parse(await readFile(file, 'utf8')).state, plan);
});

test('another browser on a second server address sees the same plan', async t => {
  const file = await household(t);
  const first = await start(t, file);
  const second = await start(t, file);
  await put(first, { version: 0, state: plan });
  deepEqual(await (await fetch(`${second}/api/state`)).json(), { version: 1, state: plan });
});

test('a stale browser cannot overwrite a newer household plan', async t => {
  const origin = await start(t, await household(t));
  await put(origin, { version: 0, state: plan });
  const newer = { ...plan, pantry: { oil: 70 } };
  equal((await put(origin, { version: 1, state: newer })).status, 200);

  const stale = await put(origin, { version: 1, state: plan });
  equal(stale.status, 409);
  deepEqual(await stale.json(), { version: 2, state: newer });
});

test('simultaneous first saves keep exactly one plan', async t => {
  const origin = await start(t, await household(t));
  const statuses = (await Promise.all([put(origin, { version: 0, state: plan }), put(origin, { version: 0, state: plan })])).map(r => r.status);
  deepEqual(statuses.sort(), [200, 409]);
  equal((await (await fetch(`${origin}/api/state`)).json()).version, 1);
});

test('the household plan rejects other sites, wrong formats and malformed plans', async t => {
  const origin = await start(t, await household(t));
  equal((await put(origin, { version: 0, state: plan }, { Origin: 'http://evil.test' })).status, 403);
  equal((await put(origin, JSON.stringify({ version: 0, state: plan }), { 'Content-Type': 'text/plain' })).status, 415);
  equal((await put(origin, '{not json')).status, 413);
  equal((await put(origin, { version: 0, state: { ...plan, pantry: { oil: -1 } } })).status, 400);
  equal((await put(origin, { version: 0, state: { ...plan, weeks: { soon: {} } } })).status, 400);
  equal((await put(origin, { version: 'one', state: plan })).status, 400);
  const oversized = await put(origin, { version: 0, state: { ...plan, exampleIds: Array(40_000).fill('example-id') } });
  equal(oversized.status, 413);
  match((await oversized.json()).error, /too large/);
  deepEqual(await (await fetch(`${origin}/api/state`)).json(), { version: 0, state: null });
});
