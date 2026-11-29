import { deepEqual, equal, match } from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server.mjs';

const fakeToken = 'test-token';
const landingUrl = 'https://graph.whisk.com/v1/lists/transfers/aValidTransfer-123/landing';
const defaultItems = [' 480 g M&S Salmon fillets ', '2 Lemons'];

async function start(t, settings) {
  const server = createApp(settings);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

function post(origin, payload, headers = {}) {
  return fetch(`${origin}/api/transfer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  });
}

function unexpectedCall() {
  throw new Error('Upstream transfer should not be called');
}

test('configuration and fallback explain when the API token is missing', async t => {
  const origin = await start(t, { token: null, send: unexpectedCall });
  const configuration = await fetch(`${origin}/api/config`);
  deepEqual(await configuration.json(), { transfer: false });
  const transfer = await post(origin, { retailer: 'ocado', items: defaultItems });
  equal(transfer.status, 503);
  match((await transfer.json()).error, /token/i);
});

test('Whisk receives the list and allowlist for only the chosen retailer', async t => {
  const calls = [];
  const origin = await start(t, { token: fakeToken, send: async (endpoint, options) => {
    calls.push({ endpoint, options });
    return Response.json({ landingUrl });
  } });
  const configuration = await fetch(`${origin}/api/config`);
  deepEqual(await configuration.json(), { transfer: true });
  for (const [retailer, target] of [['ocado', 'GB:Ocado'], ['tesco', 'GB:Tesco']]) {
    const response = await post(origin, { retailer, items: defaultItems }, { Origin: origin });
    equal(response.status, 200);
    deepEqual(await response.json(), { url: landingUrl });
    const { endpoint, options } = calls.at(-1);
    equal(endpoint, 'https://graph.whisk.com/v1/lists/transfers');
    equal(options.method, 'POST');
    equal(options.headers.Authorization, `Token ${fakeToken}`);
    deepEqual(JSON.parse(options.body), {
      rawItems: ['480 g M&S Salmon fillets', '2 Lemons'], country: 'GB', language: 'en',
      allowedRetailers: [target], utm_source: 'home-dinners',
    });
  }
  equal(calls.length, 2);
});

test('invalid and cross-origin requests never reach Whisk', async t => {
  let calls = 0;
  const origin = await start(t, { token: fakeToken, send: async () => { calls += 1; unexpectedCall(); } });
  const valid = { retailer: 'tesco', items: defaultItems };
  const invalid = ['{', null, { ...valid, retailer: 'asda' }, { ...valid, retailer: {} },
    { ...valid, retailer: { toString: null, valueOf: null } },
    { ...valid, items: [] }, { ...valid, items: ['   '] }, { ...valid, items: [42] },
    { ...valid, items: ['milk\ncheese'] }, { ...valid, items: Array(61).fill('milk') },
    { ...valid, items: ['x'.repeat(161)] }, { ...valid, items: ['x'.repeat(17_000)] }];
  for (const payload of invalid) {
    const response = await post(origin, payload);
    equal(response.status, 400);
    match((await response.json()).error, /choose ocado or tesco/i);
  }
  const disallowedType = await post(origin, valid, { 'Content-Type': 'text/plain' });
  equal(disallowedType.status, 415);
  await disallowedType.json();
  const otherOrigin = await post(origin, valid, { Origin: 'https://other-app.example' });
  equal(otherOrigin.status, 403);
  await otherOrigin.json();
  equal(calls, 0);
});

test('malformed links and upstream failures return a fallback without revealing provider details', async t => {
  const blockedLinks = [undefined, 'not a URL', 'http://graph.whisk.com/v1/lists/transfers/abc/landing',
    'https://shop.example/v1/lists/transfers/abc/landing', 'https://graph.whisk.com/landing'];
  const replies = [
    ...blockedLinks.map(url => () => Response.json({ landingUrl: url })),
    () => Response.json({ error: 'private upstream details' }, { status: 401 }),
    () => { throw new Error('private upstream details'); },
  ];
  const origin = await start(t, { token: fakeToken, send: async () => replies.shift()() });
  for (let index = 0; index < blockedLinks.length + 2; index += 1) {
    const response = await post(origin, { retailer: 'tesco', items: defaultItems });
    equal(response.status, 502);
    const payload = await response.json();
    deepEqual(Object.keys(payload), ['error']);
    match(payload.error, /Try again or use the retailer links/);
  }
});
