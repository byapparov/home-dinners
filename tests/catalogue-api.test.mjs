import { deepEqual, equal, match, ok } from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { ingredients, recipes, useCatalogue } from '../public/catalogue.mjs';
import { findRecipe, menuFor } from '../public/planner.mjs';
import { createApp } from '../server.mjs';

async function start(t, catalogue) {
  const server = createApp({ token: null, catalogue });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  return `http://127.0.0.1:${server.address().port}`;
}

test('the server sends the catalogue it reads from the database', async t => {
  const origin = await start(t, async () => ({ ingredients: { lemon: ingredients.lemon }, recipes: [] }));
  const response = await fetch(`${origin}/api/catalogue`);
  equal(response.status, 200);
  deepEqual(await response.json(), { ingredients: { lemon: ingredients.lemon }, recipes: [] });
});

test('an unavailable database answers 503 so pages keep their built-in recipes', async t => {
  const origin = await start(t, async () => { throw new Error('connect ECONNREFUSED'); });
  const response = await fetch(`${origin}/api/catalogue`);
  equal(response.status, 503);
  match((await response.json()).error, /unavailable/);
});

test('pages switch to a served catalogue only when it covers every recipe ingredient', () => {
  const copy = structuredClone({ ingredients, recipes });
  const before = recipes.map(recipe => recipe.id);

  const broken = structuredClone(copy);
  delete broken.ingredients.lemon;
  equal(useCatalogue(broken), false);
  equal(useCatalogue({ recipes: [] }), false);
  deepEqual(recipes.map(recipe => recipe.id), before);

  const served = structuredClone(copy);
  served.recipes = served.recipes.slice(0, 4);
  served.recipes[0].name = 'Served from Postgres';
  ok(useCatalogue(served));
  equal(recipes.length, 4);
  equal(findRecipe(served.recipes[0].id).name, 'Served from Postgres');
  deepEqual(menuFor('2026-11-30'), served.recipes.map(recipe => recipe.id));
  equal(ingredients.lemon.offers.ocado.length, copy.ingredients.lemon.offers.ocado.length);
});
