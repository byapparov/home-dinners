import { createServer } from 'node:http';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { databaseUrl, readCatalogue } from './db/catalogue.mjs';
import { isRecord, loadHousehold, saveHousehold, validState } from './db/household.mjs';

const files = new URL('./public/', import.meta.url);
const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2',
};
const whiskRetailers = { ocado: 'GB:Ocado', tesco: 'GB:Tesco' };
const transferEndpoint = 'https://graph.whisk.com/v1/lists/transfers';

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

async function readBody(request, limit = 16_384) {
  const pieces = [];
  let bytes = 0;
  try {
    for await (const piece of request.iterator({ destroyOnReturn: false })) {
      bytes += piece.length;
      if (bytes > limit) return undefined;
      pieces.push(piece);
    }
    return JSON.parse(Buffer.concat(pieces).toString());
  } catch {
    return undefined;
  }
}

function validTransfer(body) {
  return body && typeof body.retailer === 'string' && Object.hasOwn(whiskRetailers, body.retailer)
    && Array.isArray(body.items) && body.items.length > 0 && body.items.length <= 60
    && body.items.every(item => typeof item === 'string' && item.trim() && item.length <= 160 && !/[\r\n\0]/.test(item));
}

async function transfer(request, response, token, send) {
  if (!token) return json(response, 503, { error: 'Basket transfer needs a Whisk API token. Use the retailer links or copy your list.' });
  if (request.headers.origin && request.headers.origin !== `http://${request.headers.host}`) {
    return json(response, 403, { error: 'Open the planner and try again from its basket page.' });
  }
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return json(response, 415, { error: 'The basket must be sent as JSON.' });
  }
  const body = await readBody(request);
  if (!validTransfer(body)) return json(response, 400, { error: 'Choose Ocado or Tesco and send a list with at least one item.' });

  try {
    const result = await send(transferEndpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rawItems: body.items.map(item => item.trim()), country: 'GB', language: 'en',
        allowedRetailers: [whiskRetailers[body.retailer]], utm_source: 'home-dinners',
      }),
    });
    if (!result.ok) throw new Error('Transfer service rejected the request');
    const landing = new URL((await result.json()).landingUrl);
    if (landing.origin !== 'https://graph.whisk.com' || landing.username || landing.password
      || !/^\/v1\/lists\/transfers\/[\w-]+\/landing\/?$/.test(landing.pathname)) throw new Error('Invalid review URL');
    return json(response, 200, { url: landing.href });
  } catch {
    return json(response, 502, { error: 'Samsung Food could not create a review link. Try again or use the retailer links.' });
  }
}

const stateLimit = 262_144;
const stateWrites = new Map();

function sameOrigin(request) {
  return !request.headers.origin || request.headers.origin === `http://${request.headers.host}`;
}

async function loadState(file) {
  try {
    const stored = JSON.parse(await readFile(file, 'utf8'));
    if (Number.isInteger(stored.version) && validState(stored.state)) return { version: stored.version, state: stored.state };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(`Could not read ${file}: ${error.message}`);
  }
  return { version: 0, state: null };
}

// Writes to one file run one at a time, so a version check and its write cannot interleave.
function queueWrite(file, task) {
  const next = (stateWrites.get(file) ?? Promise.resolve()).then(task, task);
  stateWrites.set(file, next.catch(() => {}));
  return next;
}

// A household file on this computer. Used by the tests, and when HOME_COOKING_STATE names a file.
export function fileStore(file) {
  return {
    load: () => loadState(file),
    save: (expected, state) => queueWrite(file, async () => {
      const current = await loadState(file);
      if (expected !== current.version) return { conflict: current };
      const version = current.version + 1;
      await mkdir(dirname(file), { recursive: true });
      const temporary = `${file}.${process.pid}.tmp`;
      await writeFile(temporary, JSON.stringify({ version, savedAt: new Date().toISOString(), state }));
      await rename(temporary, file);
      return { version };
    }),
  };
}

// The household copy in Postgres, shared by every server address and kept across restarts.
export function databaseStore(db = database) {
  return { load: () => loadHousehold(db()), save: (expected, state) => saveHousehold(db(), expected, state) };
}

async function serveState(response, store) {
  try {
    return json(response, 200, await store.load());
  } catch (error) {
    console.error(`Could not read the household plan: ${error.message}`);
    return json(response, 503, { error: 'The household plan is unavailable. This browser keeps its own copy for now.' });
  }
}

async function saveState(request, response, store) {
  if (!sameOrigin(request)) return json(response, 403, { error: 'Open the planner and try again.' });
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return json(response, 415, { error: 'The plan must be sent as JSON.' });
  }
  const body = await readBody(request, stateLimit);
  if (body === undefined) {
    // Discard any unread upload so the browser receives the answer instead of waiting to finish sending.
    request.resume();
    response.setHeader('Connection', 'close');
    return json(response, 413, { error: 'The plan is too large or not valid JSON.' });
  }
  if (!isRecord(body) || !Number.isInteger(body.version) || !validState(body.state)) {
    return json(response, 400, { error: 'The plan is missing weeks, pantry or example details.' });
  }
  try {
    const result = await store.save(body.version, body.state);
    return result.conflict ? json(response, 409, result.conflict) : json(response, 200, { version: result.version });
  } catch (error) {
    console.error(`Could not save the household plan: ${error.message}`);
    return json(response, 503, { error: 'The household plan could not be saved. This browser keeps the change for now.' });
  }
}

let pool;

// The connection opens on first use, so the planner still starts while Postgres is down.
function database() {
  pool ??= new pg.Pool({ connectionString: databaseUrl(), max: 4, connectionTimeoutMillis: 2000 });
  return pool;
}

function databaseCatalogue() {
  return readCatalogue(database());
}

async function serveCatalogue(response, catalogue) {
  try {
    return json(response, 200, await catalogue());
  } catch (error) {
    console.error(`Could not read the catalogue: ${error.message}`);
    return json(response, 503, { error: 'The recipe database is unavailable. The planner uses its built-in recipes.' });
  }
}

export function createApp({ token = process.env.WHISK_API_TOKEN?.trim(), send = fetch, stateFile = process.env.HOME_COOKING_STATE,
  store = stateFile ? fileStore(stateFile) : databaseStore(), catalogue = databaseCatalogue } = {}) {
  return createServer(async (request, response) => {
    let path;
    try { path = new URL(request.url, 'http://localhost').pathname; }
    catch { return json(response, 400, { error: 'Invalid request path.' }); }
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Content-Security-Policy', "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'");
    if (path === '/api/config' && request.method === 'GET') return json(response, 200, { transfer: Boolean(token) });
    if (path === '/api/transfer' && request.method === 'POST') return transfer(request, response, token, send);
    if (path === '/api/catalogue' && request.method === 'GET') return serveCatalogue(response, catalogue);
    if (path === '/api/state' && request.method === 'GET') return serveState(response, store);
    if (path === '/api/state' && request.method === 'PUT') return saveState(request, response, store);
    if (request.method !== 'GET' && request.method !== 'HEAD') return json(response, 405, { error: 'Method unavailable.' });

    const filename = path === '/' ? 'index.html' : path.slice(1);
    const type = contentTypes[extname(filename)];
    if (!type || !/^(?:(?:images|fonts)\/)?[a-z0-9.-]+$/i.test(filename)) return json(response, 404, { error: 'Page unavailable.' });
    try {
      const content = await readFile(new URL(filename, files));
      response.writeHead(200, { 'Content-Type': type, 'Content-Length': content.length, 'Cache-Control': 'no-cache' });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch {
      json(response, 404, { error: 'Page unavailable.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // HOME_COOKING_HOST accepts several comma-separated addresses, e.g. a loopback and a home Wi-Fi address.
  const hosts = (process.env.HOME_COOKING_HOST ?? '127.0.0.1').split(',').map(host => host.trim()).filter(Boolean);
  const port = Number(process.env.HOME_COOKING_PORT ?? 3005);
  // An address that is not up yet, such as Wi-Fi at boot, is retried without stopping the others.
  for (const host of hosts) {
    const server = createApp();
    server.on('listening', () => console.log(`Home Dinners is ready at http://${host}:${port}`));
    server.on('error', error => {
      console.error(`Could not listen on ${host}:${port}: ${error.message}. Trying again in 15 seconds.`);
      setTimeout(() => server.listen(port, host), 15_000);
    });
    server.listen(port, host);
  }
}
