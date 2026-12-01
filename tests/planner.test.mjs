import { deepEqual, equal, match, notDeepEqual, ok } from 'node:assert/strict';
import test from 'node:test';
import { ingredients, qualityMarks, recipes } from '../public/catalogue.mjs';
import { recipeCountries } from '../public/classics.mjs';
import { addDays, basketList, dateLabel, findRecipe, isWeekStart, makePlan, menuFor, newWeek, packFor, startingWeek, transferItems, wantedMarks } from '../public/planner.mjs';

const monday = '2026-11-30';
const pairedPlan = () => ({
  ...newWeek(monday),
  meals: ['lemon-chicken', 'chickpea-bowl', 'broccoli-pasta', 'salmon-rice'],
});
const line = (basket, id) => basket.lines.find(item => item.id === id);
const covered = (basket, id) => basket.covered.find(item => item.id === id)?.amount;

function fullPantry(plan) {
  const pantry = {};
  for (const mealId of plan.meals) {
    for (const [id, amount] of Object.entries(findRecipe(mealId).needs)) {
      pantry[id] = (pantry[id] ?? 0) + amount;
    }
  }
  return pantry;
}

test('a weekly plan has two deliveries of two distinct complete recipes', () => {
  const plan = newWeek(monday);
  deepEqual(plan.days, [0, 3]);
  equal(plan.meals.length, 4);
  equal(new Set(plan.meals).size, 4);
  for (const mealId of plan.meals) {
    const recipe = findRecipe(mealId);
    ok(recipe.minutes > 0 && recipe.steps.length >= 2);
    for (const [id, amount] of Object.entries(recipe.needs)) {
      ok(Object.hasOwn(ingredients, id));
      ok(Number.isInteger(amount) && amount > 0);
    }
  }
  notDeepEqual(menuFor(monday, 1), plan.meals);
  notDeepEqual(menuFor(addDays(monday, 7)), plan.meals);
});

test('week boundaries use London time and date arithmetic crosses months', () => {
  equal(startingWeek(new Date('2026-06-01T22:59:00Z')), '2026-06-01');
  equal(startingWeek(new Date('2026-06-01T23:01:00Z')), '2026-06-08');
  equal(startingWeek(new Date('2026-11-27T23:59:00Z')), monday);
  equal(addDays(monday, 3), '2026-12-03');
  equal(dateLabel('2026-12-03', { weekday: 'long', day: 'numeric', month: 'short' }), 'Thursday 3 Dec');
});

test('a linked week must be a real ISO date that falls on a Monday', () => {
  equal(isWeekStart(monday), true);
  equal(isWeekStart('2024-02-26'), true);
  equal(isWeekStart('0001-01-01'), true);
  equal(isWeekStart('9999-12-20'), true);
  for (const date of ['2026-11-29', '2026-12-01', '2021-02-29', '2026-13-07', '2026-11-30T00:00:00Z', '2026-1-05', '', null]) {
    equal(isWeekStart(date), false, JSON.stringify(date));
  }
  equal(isWeekStart('0000-01-03'), false);
  equal(isWeekStart('9999-12-27'), false);
});

test('classic recipes have distinct IDs, country flags, named sources and the requested choices', () => {
  const classics = recipes.filter(recipe => recipe.classic);
  equal(new Set(recipes.map(recipe => recipe.id)).size, recipes.length);
  const origins = {
    MA: ['Morocco', '🇲🇦'], JP: ['Japan', '🇯🇵'], IN: ['India', '🇮🇳'], GR: ['Greece', '🇬🇷'],
    PK: ['Pakistan', '🇵🇰'], TH: ['Thailand', '🇹🇭'], KR: ['South Korea', '🇰🇷'], ID: ['Indonesia', '🇮🇩'],
  };
  for (const [code, [name, flag]] of Object.entries(origins)) {
    deepEqual(recipeCountries[code], { name, flag });
    ok(classics.some(recipe => recipe.country === code), name);
  }
  const requiredDinners = {
    'classic-miso-soup-saba': 'JP',
    'classic-tonjiru': 'JP',
    'classic-chicken-karahi': 'PK',
    'classic-pakistani-chana-pulao': 'PK',
  };
  for (const [id, code] of Object.entries(requiredDinners)) {
    const recipe = classics.find(option => option.id === id);
    equal(recipe?.country, code, id);
    if (code === 'JP') ok(recipe.needs.miso > 0 && recipe.needs.dashi > 0, id);
  }
  for (const recipe of classics) {
    ok(recipeCountries[recipe.country], recipe.id);
    ok(recipe.inspiration?.name.trim(), recipe.id);
    const source = new URL(recipe.inspiration.url);
    equal(source.protocol, 'https:', recipe.id);
    ok(source.pathname !== '/', recipe.id);
  }
});

test('fibre-rich and classic recipes have ingredient packs and a complete basket at both retailers', () => {
  const checkedRecipes = recipes.filter(recipe => recipe.fibre || recipe.classic);
  const internationalRecipes = {
    'chickpea-apricot-tagine': 'Moroccan-inspired',
    'soy-ginger-salmon': 'Japanese-inspired',
    'spinach-chana-masala': 'Indian-inspired',
    'chicken-souvlaki-pitta': 'Greek-inspired',
  };
  for (const [id, cuisine] of Object.entries(internationalRecipes)) {
    const recipe = checkedRecipes.find(option => option.id === id);
    equal(recipe?.cuisine, cuisine);
    ok(recipe.fibre, id);
  }
  const companionMeals = recipes.filter(recipe => !recipe.fibre && !recipe.classic).slice(0, 3).map(recipe => recipe.id);

  for (const recipe of checkedRecipes) {
    const plan = { ...newWeek(monday), meals: [recipe.id, ...companionMeals] };
    const needs = Object.entries(recipe.needs);
    ok(needs.length > 0 && recipe.steps.length >= 2, recipe.id);
    const firstDeliveryAmounts = Object.entries(fullPantry({ meals: plan.meals.slice(0, 2) }));
    for (const retailer of ['ocado', 'tesco']) {
      for (const [id, amount] of needs) {
        const label = `${recipe.id} / ${retailer} / ${id}`;
        const ingredient = ingredients[id];
        ok(Number.isInteger(amount) && amount > 0, label);
        ok(ingredient && ['g', 'ml', 'each'].includes(ingredient.unit), label);
        const offers = ingredient.offers[retailer];
        ok(offers?.length > 0, label);
        ok(offers.every(offer => Number.isInteger(offer.size) && offer.size > 0
          && Number.isInteger(offer.price) && offer.price > 0), label);
      }

      const basket = makePlan(plan, {}, { 0: retailer }).orders[0];
      equal(basket.retailer, retailer);
      ok(Number.isSafeInteger(basket.total) && basket.total > 0, `${recipe.id} / ${retailer}`);
      equal(basket.lines.length, firstDeliveryAmounts.length, `${recipe.id} / ${retailer}`);
      for (const [id, amount] of firstDeliveryAmounts) {
        const label = `${recipe.id} / ${retailer} / ${id}`;
        const demand = line(basket, id);
        equal(demand?.missing, amount, label);
        ok(Number.isInteger(demand.pack.count) && demand.pack.count >= 1
          && demand.pack.amount >= demand.missing, label);
      }
    }
  }
});

test('lemon and paprika chicken uses white long-grain rice from its own pantry stock', () => {
  const recipe = findRecipe('lemon-chicken');
  const plan = pairedPlan();
  equal(recipe.needs.whiteRice, 240);
  equal(recipe.needs.rice, undefined);
  equal(ingredients.whiteRice.name, 'Dry white long-grain rice');

  const brownOnly = makePlan(plan, { rice: 1000 }).orders[0];
  equal(line(brownOnly, 'whiteRice').missing, 240);
  equal(covered(brownOnly, 'whiteRice'), undefined);

  const partialWhite = makePlan(plan, { rice: 1000, whiteRice: 90 }).orders[0];
  equal(line(partialWhite, 'whiteRice').missing, 150);
  equal(covered(partialWhite, 'whiteRice'), 90);

  const enoughWhite = makePlan(plan, { rice: 1000, whiteRice: 240 }).orders[0];
  equal(line(enoughWhite, 'whiteRice'), undefined);
  equal(covered(enoughWhite, 'whiteRice'), 240);
  equal(enoughWhite.subtotal, brownOnly.subtotal - line(brownOnly, 'whiteRice').pack.cost);
});

test('available pantry quantities are allocated to the earlier delivery before the next', () => {
  const pantry = { rice: 210, yoghurt: 350, paprika: 5 };
  const { orders: [first, second] } = makePlan(pairedPlan(), pantry);
  equal(covered(first, 'rice'), 200);
  equal(line(first, 'rice'), undefined);
  equal(covered(second, 'rice'), 10);
  equal(line(second, 'rice').missing, 230);
  equal(covered(first, 'yoghurt'), 300);
  equal(covered(second, 'yoghurt'), 50);
  equal(line(second, 'yoghurt').missing, 250);
  equal(line(first, 'paprika'), undefined);
  equal(line(second, 'paprika').missing, 4);
  deepEqual(second.covered.find(item => item.id === 'rice'), {
    id: 'rice', amount: 10, fromPantry: 10, fromPrevious: 0,
  });
  deepEqual(pantry, { rice: 210, yoghurt: 350, paprika: 5 });
});

test('whole packs cover shortages and durable surplus can reduce a later shop', () => {
  const { orders: [first, second], remaining } = makePlan(pairedPlan(), {});
  const rice = line(first, 'rice');
  deepEqual([rice.need, rice.pack.count, rice.pack.size, rice.pack.surplus], [200, 1, 500, 300]);
  deepEqual(second.covered.find(item => item.id === 'rice'), {
    id: 'rice', amount: 240, fromPantry: 0, fromPrevious: 240,
  });
  equal(line(second, 'rice'), undefined);
  equal(remaining.rice, 60);
  equal(line(first, 'yoghurt').pack.surplus, 200);
  equal(covered(second, 'yoghurt'), undefined);
  equal(line(second, 'yoghurt').missing, 300);
  equal(remaining.yoghurt, undefined);
  equal(first.subtotal, first.lines.reduce((total, row) => total + row.pack.count * row.pack.price, 0));
});

test('retailer comparison keeps selections intact and honours the quality preference', () => {
  const plan = pairedPlan();
  const start = makePlan(plan, {}, { 0: 'ocado' }).orders[0];
  equal(plan.shops[0], 'tesco');
  equal(start.retailer, 'ocado');
  match(line(start, 'chicken').pack.title, /^M&S/);
  ok(transferItems(start).some(item => /^600 g M&S Chicken breast$/.test(item)));
  plan.preferMarks = false;
  const value = makePlan(plan, {}, { 0: 'ocado' }).orders[0];
  ok(value.subtotal < start.subtotal);
  ok(!line(value, 'chicken').pack.marks.includes('ms'));
  ok(transferItems(value).some(item => /^600 g Chicken breast$/.test(item)));
  const beans = packFor(ingredients.greenBeans, 'tesco', 400, ['ms']);
  deepEqual([beans.count, beans.amount, beans.surplus, beans.cost], [2, 440, 40, 300]);
});

test('quality preferences rank packs by the marks they carry and never rule a pack out', () => {
  const plan = pairedPlan();
  const ocado = preferences => makePlan(plan, {}, { 0: 'ocado' }, preferences).orders[0];
  // British only: the cheaper British pack wins over the M&S one, which is also British.
  const british = line(ocado({ '*': ['british'] }), 'chicken').pack;
  deepEqual([british.title, british.matched], ['Ocado British chicken breast', ['british']]);
  // Both marks: the pack carrying both wins even though it costs more.
  equal(line(ocado({ '*': ['british', 'ms'] }), 'chicken').pack.title, 'M&S British chicken breast');
  // An ingredient's own list replaces the list for all ingredients; an empty list means cheapest.
  const own = ocado({ '*': ['ms'], chicken: [] });
  equal(line(own, 'chicken').pack.title, 'Ocado British chicken breast');
  // A mark no pack carries leaves every pack in the running.
  equal(line(ocado({ '*': ['organic'] }), 'chicken').pack.title, 'Ocado British chicken breast');
  // Unknown marks are ignored, and the transfer list names the range and the preferred marks.
  deepEqual(wantedMarks({ '*': ['ms', 'no-such-mark'] }, 'chicken'), ['ms']);
  ok(transferItems(ocado({ '*': ['british', 'ms'] })).includes('600 g M&S British Chicken breast'));
  // Every built-in pack's marks come from the fixed list.
  for (const ingredient of Object.values(ingredients)) {
    for (const pack of Object.values(ingredient.offers).flat()) ok(pack.marks.every(mark => qualityMarks[mark]), pack.title);
  }
});

test('minimums, surcharge boundaries and manual extras affect only their delivery', () => {
  const plan = newWeek(monday);
  const pantry = fullPantry(plan);
  function basketAt(store, cost) {
    plan.shops[0] = store;
    plan.extras[0] = [{ name: 'A planned household shop', cost }];
    return makePlan(plan, pantry).orders[0];
  }

  const [emptyFirst, emptySecond] = makePlan(plan, pantry).orders;
  for (const empty of [emptyFirst, emptySecond]) {
    deepEqual([empty.total, empty.deliveryFee, empty.smallFee, empty.minimumGap, empty.hasItems], [0, 0, 0, 0, false]);
  }
  const below = basketAt('ocado', 3999);
  equal(below.minimumGap, 1);
  equal(below.smallFee, 0);
  const eligible = basketAt('ocado', 4000);
  equal(eligible.minimumGap, 0);
  equal(eligible.smallFee, 100);
  equal(eligible.total, 4499);
  equal(basketAt('ocado', 7500).smallFee, 100);
  equal(basketAt('ocado', 7501).smallFee, 0);
  equal(basketAt('tesco', 4999).smallFee, 500);
  const tesco = basketAt('tesco', 5000);
  equal(tesco.smallFee, 0);
  equal(tesco.total, 5350);
  deepEqual(basketList(tesco), ['A planned household shop']);
  deepEqual(transferItems(tesco), ['A planned household shop']);
  equal(makePlan(plan, pantry).orders[1].total, 0);
});

test('ingredient highlights in method steps are balanced and never empty', () => {
  for (const recipe of recipes) {
    for (const step of recipe.steps) {
      equal((step.match(/\*\*/g) ?? []).length % 2, 0, `${recipe.id}: ${step}`);
      ok(!/\*\*\s*\*\*/.test(step), `${recipe.id}: ${step}`);
    }
  }
  for (const id of ['lemon-chicken', 'paprika-salmon', 'chicken-souvlaki-pitta', 'classic-kimchi-jjigae']) {
    ok(findRecipe(id).steps.some(step => step.includes('**')), id);
  }
});
