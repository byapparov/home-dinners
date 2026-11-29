import { ingredients, recipes, retailers, searchUrl } from './catalogue.mjs';

const dayMilliseconds = 86_400_000;
const rotationStart = '2026-11-30';
export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function dateFor(iso) {
  return new Date(`${iso}T00:00:00Z`);
}

export function isWeekStart(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // A linked week must fit entirely in the supported four-digit calendar years.
  if (value < '0001-01-01' || value > '9999-12-25') return false;
  const date = dateFor(value);
  return date.getUTCDay() === 1 && date.toISOString().slice(0, 10) === value;
}

export function addDays(iso, days) {
  return new Date(dateFor(iso).getTime() + days * dayMilliseconds).toISOString().slice(0, 10);
}

export function startingWeek(now = new Date()) {
  const formatted = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London', dateStyle: 'short' }).format(now);
  const day = (dateFor(formatted).getUTCDay() + 6) % 7;
  return addDays(formatted, day === 0 ? 0 : 7 - day);
}

export function dateLabel(iso, options) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(dateFor(iso));
}

export function menuFor(week, revision = 0) {
  const weekNumber = Math.round((dateFor(week) - dateFor(rotationStart)) / (7 * dayMilliseconds));
  const offset = ((weekNumber * 3 + revision * 3) % recipes.length + recipes.length) % recipes.length;
  return Array.from({ length: 4 }, (_, index) => recipes[(offset + index) % recipes.length].id);
}

export function newWeek(week) {
  return {
    revision: 0,
    meals: menuFor(week),
    days: [0, 3],
    shops: ['tesco', 'tesco'],
    extras: [[], []],
    fees: [Object.fromEntries(Object.entries(retailers).map(([key, value]) => [key, value.fee])),
      Object.fromEntries(Object.entries(retailers).map(([key, value]) => [key, value.fee]))],
    preferMarks: true,
  };
}

export function findRecipe(id) {
  return recipes.find(recipe => recipe.id === id);
}

export function quantity(amount, unit) {
  return unit === 'each' ? String(amount) : `${amount} ${unit}`;
}

export function pounds(pence) {
  return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(pence / 100);
}

export function packFor(ingredient, retailer, missing, preferMarks) {
  const choices = ingredient.offers[retailer];
  const preferred = preferMarks ? choices.filter(pack => pack.premium) : [];
  return (preferred.length ? preferred : choices).map(pack => {
    const count = Math.ceil(missing / pack.size);
    const amount = count * pack.size;
    return { ...pack, count, amount, cost: count * pack.price, surplus: amount - missing };
  }).sort((first, second) => {
    // For short-lived food, value spare food at half its unit price when comparing packs.
    const score = option => option.cost + (ingredient.carry ? 0 : option.surplus * option.price / option.size / 2);
    return score(first) - score(second) || first.surplus - second.surplus;
  })[0];
}

function makeBasket({ mealIds, pantry, carry, retailer, preferMarks, slotFee, extras }) {
  const demand = {};
  for (const id of mealIds) {
    for (const [key, amount] of Object.entries(findRecipe(id).needs)) {
      demand[key] = (demand[key] ?? 0) + amount;
    }
  }

  const covered = [];
  const lines = [];
  for (const [id, need] of Object.entries(demand)) {
    const ingredient = ingredients[id];
    const fromPantry = Math.min(pantry[id] ?? 0, need);
    const fromPrevious = Math.min(carry[id] ?? 0, need - fromPantry);
    const amount = fromPantry + fromPrevious;
    const missing = need - amount;
    if (amount) {
      if (fromPantry) pantry[id] -= fromPantry;
      if (fromPrevious) carry[id] -= fromPrevious;
      covered.push({ id, amount, fromPantry, fromPrevious });
    }
    if (missing) {
      const pack = packFor(ingredient, retailer, missing, preferMarks);
      lines.push({ id, need, missing, pack });
      if (ingredient.carry && pack.surplus) carry[id] = pack.surplus;
    }
  }
  lines.sort((first, second) => ingredients[first.id].aisle.localeCompare(ingredients[second.id].aisle)
    || ingredients[first.id].name.localeCompare(ingredients[second.id].name));

  const shop = retailers[retailer];
  const hasItems = lines.length > 0 || extras.length > 0;
  const subtotal = lines.reduce((sum, line) => sum + line.pack.cost, 0) + extras.reduce((sum, extra) => sum + extra.cost, 0);
  const minimumGap = hasItems ? Math.max(0, shop.minimum - subtotal) : 0;
  const smallOrder = shop.inclusive ? subtotal <= shop.smallOrderAt : subtotal < shop.smallOrderAt;
  const smallFee = hasItems && !minimumGap && smallOrder ? shop.smallOrderFee : 0;
  const deliveryFee = hasItems ? slotFee : 0;
  return { retailer, lines, covered, extras, subtotal, minimumGap, deliveryFee, smallFee, total: subtotal + deliveryFee + smallFee, hasItems };
}

export function makePlan(plan, pantry, alternative = {}) {
  const pantryLeft = { ...pantry };
  const carry = {};
  const orders = plan.days.map((_, index) => {
    const retailer = alternative[index] ?? plan.shops[index];
    return makeBasket({ mealIds: plan.meals.slice(index * 2, index * 2 + 2), pantry: pantryLeft, carry, retailer, preferMarks: plan.preferMarks,
      slotFee: plan.fees[index][retailer], extras: plan.extras[index] });
  });
  const remaining = {};
  for (const [id, ingredient] of Object.entries(ingredients)) {
    const amount = (pantryLeft[id] ?? 0) + (carry[id] ?? 0);
    if (ingredient.carry && amount > 0) remaining[id] = amount;
  }
  return { orders, remaining };
}

export function basketList(basket) {
  return [
    ...basket.lines.map(({ id, pack }) => `${pack.count} × ${quantity(pack.size, ingredients[id].unit)} ${pack.title}`),
    ...basket.extras.map(extra => extra.name),
  ];
}

export function transferItems(basket) {
  return [...basket.lines.map(({ id, missing, pack }) => {
    const { name, unit } = ingredients[id];
    return `${quantity(missing, unit)} ${pack.premium ? 'M&S ' : ''}${name}`;
  }), ...basket.extras.map(extra => extra.name)];
}

export function extraLink(retailer, extra) {
  return searchUrl(retailer, extra.name);
}
