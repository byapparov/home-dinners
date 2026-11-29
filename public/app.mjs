import { examplePantry, ingredients, markKinds, qualityMarks, recipes, retailers, useCatalogue } from './catalogue.mjs';
import { recipeCountries } from './classics.mjs';
import { addDays, basketList, dateLabel, defaultMarkPreferences, extraLink, findRecipe, isWeekStart, makePlan, menuFor, newWeek, pounds, quantity, startingWeek, transferItems, wantedMarks, weekdays } from './planner.mjs';

// Prefer the catalogue from the planner's database; the bundled one covers an unavailable database.
try {
  const response = await fetch('/api/catalogue', { cache: 'no-store' });
  if (response.ok && !useCatalogue(await response.json())) console.warn('The served catalogue was incomplete, so the built-in recipes are shown.');
} catch {
  // Opened without the planner server, or the request failed.
}

const storageKey = 'home-cooking.v1';
const main = document.querySelector('#main');
const dialog = document.querySelector('#detail');
const toast = document.querySelector('#toast');
let toastTimer;
let transferEnabled = false;
let dialogTrigger;

function readState() {
  try { return JSON.parse(localStorage.getItem(storageKey)) ?? {}; }
  catch { return {}; }
}

const saved = readState();
const linkedWeek = new URL(location.href).searchParams.get('week');
const data = {
  week: [linkedWeek, saved.week].find(isWeekStart) ?? startingWeek(),
  weeks: saved.weeks ?? {},
  pantry: saved.pantry ?? { ...examplePantry },
  exampleIds: saved.exampleIds ?? Object.keys(examplePantry).filter(id => !saved.pantry || (saved.example && saved.pantry[id] === examplePantry[id])),
  markPreferences: saved.markPreferences,
};

// The household's quality preferences; plans saved before quality marks use the default.
function preferences() {
  return data.markPreferences ?? defaultMarkPreferences;
}

function planFor(plan, alternative) {
  return makePlan(plan, data.pantry, alternative, preferences());
}

function markNames(marks) {
  return Object.keys(qualityMarks).filter(mark => marks.includes(mark)).map(mark => qualityMarks[mark].name);
}

// The household copy lives on the computer that serves the planner. This browser keeps a cached copy
// and its own selected week, so it still works if the server cannot be reached.
const household = { version: 0, available: false, saving: false, pending: false };

function cache() {
  try { localStorage.setItem(storageKey, JSON.stringify({ ...data, version: household.version })); }
  catch { announce('This browser could not save the change. Keep this tab open to retain it.'); }
}

function sharedState() {
  return { weeks: data.weeks, pantry: data.pantry, exampleIds: data.exampleIds, markPreferences: data.markPreferences };
}

function adopt({ version, state }) {
  household.version = version;
  Object.assign(data, { weeks: state.weeks, pantry: state.pantry, exampleIds: state.exampleIds, markPreferences: state.markPreferences });
  cache();
}

async function upload() {
  if (household.saving) { household.pending = true; return; }
  household.saving = true;
  try {
    const response = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: household.version, state: sharedState() }) });
    const result = await response.json();
    if (response.ok) {
      household.version = result.version;
      cache();
    } else if (response.status === 409 && result.state) {
      household.pending = false;
      adopt(result);
      render();
      announce('Someone else changed the plan first. Showing their version, so make your change again.');
    } else {
      throw new Error(result.error);
    }
  } catch {
    announce('Saved on this device only. The household copy could not be updated.');
  } finally {
    household.saving = false;
    if (household.pending) { household.pending = false; upload(); }
  }
}

function persist() {
  cache();
  if (household.available) upload();
}

function busy() {
  return dialog.open || household.saving || household.pending || main.contains(document.activeElement) && document.activeElement.matches('input, select, textarea');
}

async function refreshHousehold() {
  try {
    const response = await fetch('/api/state', { cache: 'no-store' });
    if (!response.ok) return;
    const latest = await response.json();
    const firstContact = !household.available;
    household.available = true;
    if (!latest.state) {
      // First device to reach a new household file shares the plan it already has.
      if (saved.weeks || saved.pantry) upload();
      return;
    }
    if (latest.version === household.version && !firstContact) return;
    if (busy()) return;
    adopt(latest);
    render();
  } catch {
    // No household copy is available, for example when the page is opened without its server.
  }
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

// Method steps mark ingredients as **name**. Escape first so only those markers become HTML.
function methodStep(step) {
  return escape(step).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function announce(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('visible');
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 4700);
}

function where() {
  const hash = location.hash;
  if (hash === '#pantry') return { page: 'pantry' };
  if (hash === '#basket-1' || hash === '#basket-2') return { page: 'basket', index: Number(hash.at(-1)) - 1 };
  return { page: 'menu' };
}

function activePlan() {
  return data.weeks[data.week] ??= newWeek(data.week);
}

function weekRange() {
  const last = addDays(data.week, 6);
  if (data.week.slice(0, 4) !== last.slice(0, 4)) {
    const options = { day: 'numeric', month: 'short', year: 'numeric' };
    return `${dateLabel(data.week, options)} – ${dateLabel(last, options)}`;
  }
  const day = dateLabel(data.week, { day: 'numeric' });
  const full = { day: 'numeric', month: 'long' };
  const start = data.week.slice(0, 7) === last.slice(0, 7) ? day : dateLabel(data.week, full);
  return `${start} – ${dateLabel(last, full)}`;
}

function deliveryLabel(day) {
  return dateLabel(addDays(data.week, day), { weekday: 'long', day: 'numeric', month: 'short' });
}

function photo(recipe) {
  const index = recipes.indexOf(recipe);
  const image = recipe.photo ? `photo-${recipe.photo}` : `sheet-${Math.floor(index / 4)} position-${index % 4}`;
  return `<div class="recipe-photo" aria-hidden="true"><span class="sheet ${image}"></span></div>`;
}

function originMark(recipe) {
  const country = recipeCountries[recipe.country];
  const flag = country?.flag ?? '⚑';
  const label = recipe.cuisine ?? country?.name ?? recipe.originRegion ?? 'House recipe';
  return `<span class="recipe-origin"><span class="recipe-flag" aria-hidden="true">${flag}</span> ${escape(label)}</span>`;
}

function mealCard(id, number) {
  const recipe = findRecipe(id);
  return `<article class="meal-card">
    <button class="recipe-open" type="button" data-recipe="${id}" aria-label="Open recipe for ${escape(recipe.name)}">
      ${photo(recipe)}
      <span class="meal-info"><span class="meal-meta"><span>${recipe.minutes} min</span><span>${recipe.protein}</span>${recipe.fibre ? '<span class="fibre-label">Fibre-focused</span>' : ''}</span>
      <strong>${escape(recipe.name)}</strong>${originMark(recipe)}<span class="meal-side">${escape(recipe.side)}</span></span>
    </button>
    <div class="meal-actions">
      <button type="button" class="text-button" data-swap="${number}"><span aria-hidden="true">⇄</span> Swap<span class="sr-only"> ${escape(recipe.name)}</span></button>
      <button type="button" class="text-button" data-move="${number}"><span aria-hidden="true">↔</span> Move<span class="sr-only"> ${escape(recipe.name)} to the other delivery</span></button>
    </div>
  </article>`;
}

function summary(orders, plan) {
  const total = orders.reduce((sum, basket) => sum + basket.total, 0);
  return `<aside class="overview" aria-labelledby="shop-title">
    <div class="shop-box">
      <h2 id="shop-title">Your deliveries</h2>
      <div class="summary-order-list">${orders.map((basket, index) => `<a class="summary-order" href="#basket-${index + 1}">
        <span class="drop-index" aria-hidden="true">${index + 1}</span>
        <span><strong>${deliveryLabel(plan.days[index])}</strong><small>${retailers[basket.retailer].name}${basket.minimumGap ? ' · below minimum' : ''}</small></span>
        <span class="summary-price">${pounds(basket.total)}</span>
        <span class="chev" aria-hidden="true">›</span>
      </a>`).join('')}</div>
      <div class="summary-total"><span>Estimated weekly total</span><strong>${pounds(total)}</strong></div>
      <p class="muted">Includes estimated delivery and small-order fees.</p>
      <a href="#basket-1" class="button primary full">Review baskets <span aria-hidden="true">↗</span></a>
    </div>
    <a class="pantry-brief" href="#pantry"><span class="pantry-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <span><strong>In your pantry</strong><small>${Object.keys(data.pantry).length} ingredients on hand${data.exampleIds.length ? ' · includes examples' : ''}</small></span><span class="chev" aria-hidden="true">›</span>
    </a>
  </aside>`;
}

function menuPage(plan, calculated) {
  const year = data.week.slice(0, 4);
  const showYear = addDays(data.week, 6).startsWith(year);
  const previousWeek = isWeekStart(addDays(data.week, -7));
  const nextWeek = isWeekStart(addDays(data.week, 7));
  return `<section class="masthead">
    <div class="headline"><p class="week-context">4 dinners <span></span> 2 deliveries</p><h1>Weekly menu</h1></div>
    <div class="mast-actions">
      <div class="week-picker" aria-label="Choose a week">
        <button type="button" data-week="-7" aria-label="Previous week" ${previousWeek ? '' : 'disabled'}>‹</button><span>${weekRange()}${showYear ? ` <small>${year}</small>` : ''}</span><button type="button" data-week="7" aria-label="Next week" ${nextWeek ? '' : 'disabled'}>›</button>
      </div>
      <button type="button" class="button secondary" data-action="refresh"><span aria-hidden="true">↻</span> Refresh menu</button>
    </div>
  </section>
  <div class="menu-layout">
    <div class="deliveries">
      ${plan.days.map((day, index) => `<section class="delivery" aria-labelledby="drop-${index + 1}">
        <header class="delivery-header">
          <div><span class="delivery-label">Delivery ${index + 1}</span><h2 id="drop-${index + 1}">${deliveryLabel(day)}</h2></div>
          <label class="weekday-picker">Planning day <select data-day="${index}" aria-label="Planning day for delivery ${index + 1}">
            ${weekdays.map((label, choice) => `<option value="${choice}" ${choice === day ? 'selected' : ''} ${index === 0 ? (choice >= plan.days[1] ? 'disabled' : '') : (choice <= plan.days[0] ? 'disabled' : '')}>${label}</option>`).join('')}
          </select></label>
        </header>
        <div class="meal-grid">${plan.meals.slice(index * 2, index * 2 + 2).map((id, position) => mealCard(id, index * 2 + position)).join('')}</div>
      </section>`).join('')}
    </div>
    ${summary(calculated.orders, plan)}
  </div>`;
}

function markChoices(name, chosen) {
  const kinds = Object.entries(markKinds).map(([kind, label]) => {
    const marks = Object.entries(qualityMarks).filter(([, mark]) => mark.kind === kind);
    return marks.length ? `<div class="mark-group"><span class="mark-kind">${label}</span>${marks.map(([code, mark]) => `<label class="mark-choice"><input type="checkbox" name="${name}" value="${code}" ${chosen.includes(code) ? 'checked' : ''}> ${escape(mark.name)}</label>`).join('')}</div>` : '';
  });
  return kinds.join('');
}

function preferenceSummary() {
  const names = markNames(wantedMarks(preferences(), '*'));
  return `<p class="preference-note">${names.length ? `Prefers ${escape(names.join(', '))}.` : 'No marks chosen yet.'} <a href="#pantry">Change in Pantry</a></p>`;
}

function preferencesPanel(names) {
  const own = Object.keys(preferences()).filter(id => id !== '*' && ingredients[id])
    .sort((a, b) => ingredients[a].name.localeCompare(ingredients[b].name));
  return `<section class="panel preferences" aria-labelledby="preferences-title">
      <header class="panel-header"><div><h2 id="preferences-title">Quality preferences</h2><p class="muted">When a week uses quality preferences, packs with these marks are chosen first. If a shop has none, the cheapest pack is used.</p></div></header>
      <fieldset class="mark-set" id="all-marks"><legend>All ingredients</legend>${markChoices('all-mark', wantedMarks(preferences(), '*'))}</fieldset>
      <form id="preference-form" class="mark-set">
        <div class="form-field"><label for="preference-item">For one ingredient instead</label><select id="preference-item" required><option value="" disabled selected>Choose an ingredient</option>${names.map(([id, ingredient]) => `<option value="${id}">${escape(ingredient.name)}</option>`).join('')}</select></div>
        <fieldset><legend class="sr-only">Marks for this ingredient</legend>${markChoices('item-mark', [])}</fieldset>
        <button type="submit" class="button secondary">Save for this ingredient</button>
      </form>
      ${own.length ? `<ul class="lined-list">${own.map(id => `<li><span><strong>${escape(ingredients[id].name)}</strong><small>${escape(markNames(preferences()[id]).join(', ') || 'No preference')}</small></span><button class="text-button" data-edit-preference="${id}" type="button">Edit<span class="sr-only"> ${escape(ingredients[id].name)}</span></button><button class="text-button subtle" data-remove-preference="${id}" type="button">Remove<span class="sr-only"> ${escape(ingredients[id].name)}</span></button></li>`).join('')}</ul>` : ''}
    </section>`;
}

// Starts the household's own preferences from the default the first time someone changes them.
function ownPreferences() {
  data.markPreferences ??= { '*': [...defaultMarkPreferences['*']] };
  return data.markPreferences;
}

function showPreference(id) {
  const chosen = preferences()[id] ?? [];
  for (const box of document.querySelectorAll('input[name="item-mark"]')) box.checked = chosen.includes(box.value);
}

function pantryPage(calculated) {
  const names = Object.entries(ingredients).sort((a, b) => a[1].name.localeCompare(b[1].name));
  const stocks = names.filter(([id]) => data.pantry[id] > 0);
  const leftovers = names.filter(([id]) => calculated.remaining[id] > 0);
  return `<section class="masthead short"><div class="headline"><h1>Pantry</h1><p>Tell the planner what you have so it only shops for what’s missing.</p></div></section>
  <div class="menu-layout subpage-layout">
    <section class="panel" aria-labelledby="on-hand">
      <header class="panel-header"><div><h2 id="on-hand">On hand</h2><p class="muted">${data.exampleIds.length ? 'Includes example stock. Update these amounts to match your kitchen.' : `${stocks.length} ingredients available for planning.`}</p></div>
        ${data.exampleIds.length ? '<button class="button secondary" type="button" data-action="clear-example">Clear example</button>' : ''}</header>
      <form class="form-line" id="pantry-form">
        <div class="form-field"><label for="pantry-item">Ingredient</label><select id="pantry-item" required><option value="" disabled selected>Choose an ingredient</option>${names.map(([id, ingredient]) => `<option value="${id}">${escape(ingredient.name)}</option>`).join('')}</select></div>
        <div class="form-field"><label for="pantry-amount">Quantity <span id="pantry-unit"></span></label><input id="pantry-amount" type="number" min="1" max="99999" step="1" placeholder="0" required></div>
        <button type="submit" class="button primary">Save quantity</button>
      </form>
      ${stocks.length === 0 ? '<p class="empty">Your pantry is empty. Add a spice or staple to start.</p>' : `<ul class="lined-list pantry-list">${stocks.map(([id, ingredient]) => `<li><span><strong>${escape(ingredient.name)}</strong><small>${ingredient.aisle}</small></span><span>${quantity(data.pantry[id], ingredient.unit)}</span><button class="text-button" data-edit-stock="${id}" type="button">Edit<span class="sr-only"> ${ingredient.name}</span></button><button class="text-button subtle" data-remove-stock="${id}" type="button">Remove<span class="sr-only"> ${ingredient.name}</span></button></li>`).join('')}</ul>`}
    </section>
    <aside class="panel projection" aria-labelledby="leftovers-title">
      <h2 id="leftovers-title">Projected leftovers</h2><p class="muted">After the week of ${weekRange()}. Check what’s actually left before you update the pantry.</p>
      ${leftovers.length ? `<ul class="lined-list">${leftovers.map(([id, ingredient]) => `<li><span>${escape(ingredient.name)}</span><strong>${quantity(calculated.remaining[id], ingredient.unit)}</strong></li>`).join('')}</ul>` : '<p class="empty">There are no projected cupboard or hardy produce leftovers.</p>'}
    </aside>
    ${preferencesPanel(names)}
  </div>`;
}

function retailerChoice(plan, index, key) {
  const comparison = planFor(plan, { [index]: key }).orders[index];
  const selected = plan.shops[index] === key;
  const note = comparison.minimumGap ? `${pounds(comparison.minimumGap)} short of minimum` : 'Estimated with fees';
  return `<label class="retailer-choice${selected ? ' selected' : ''}">
    <input type="radio" name="store" value="${key}" data-retailer="${index}" ${selected ? 'checked' : ''}>
    <span><strong>${retailers[key].name}</strong><small>${note}</small></span><strong>${pounds(comparison.total)}</strong>
  </label>`;
}

function basketLine(line) {
  const { id, need, missing, pack } = line;
  const item = ingredients[id];
  const fromStock = need - missing;
  const packSize = item.unit === 'each'
    ? (pack.size === 1 ? `${pack.count} ${pack.count === 1 ? 'item' : 'items'}` : `${pack.count} × ${pack.size}-pack`)
    : `${pack.count} × ${quantity(pack.size, item.unit)}`;
  const description = [pack.title !== item.name ? pack.title : '', ...markNames(pack.marks ?? []), packSize, pack.life ? `Life ${pack.life}` : '',
    fromStock ? `${quantity(fromStock, item.unit)} already covered` : '',
    pack.surplus ? `${quantity(pack.surplus, item.unit)} spare` : ''].filter(Boolean).join(' · ');
  return `<li class="basket-line"><span><strong>${escape(item.name)}</strong><small>${escape(description)}</small></span>
    <a href="${escape(pack.url)}" target="_blank" rel="noopener noreferrer" aria-label="Shop ${escape(pack.title)} at ${retailers[pack.id.split('-')[0]].name}">Shop ↗</a><strong>${pounds(pack.cost)}</strong></li>`;
}

function basketPage(plan, calculated, index) {
  const basket = calculated.orders[index];
  const shop = retailers[basket.retailer];
  const reliesOnFirstDelivery = basket.covered.some(line => line.fromPrevious > 0);
  const groups = basket.lines.reduce((aisles, line) => {
    (aisles[ingredients[line.id].aisle] ??= []).push(line);
    return aisles;
  }, {});
  return `<section class="masthead short"><div class="headline"><h1>Delivery baskets</h1><p>Compare packs and fees before you choose a shop.</p></div></section>
  <div class="basket-switch" aria-label="Select a delivery">${plan.days.map((day, position) => `<a href="#basket-${position + 1}" ${position === index ? 'aria-current="page"' : ''}>${deliveryLabel(day)}</a>`).join('')}</div>
  <div class="menu-layout subpage-layout basket-layout">
    <section class="panel" aria-labelledby="buy-title">
      <header class="panel-header"><div><h2 id="buy-title">Shopping list</h2><p class="muted">${plan.meals.slice(index * 2, index * 2 + 2).map(id => escape(findRecipe(id).name)).join(' and ')}</p></div>${basket.hasItems ? '<button type="button" class="button secondary" data-action="copy">Copy list</button>' : ''}</header>
      ${basket.lines.length === 0 ? '<p class="empty">Your stock covers the ingredients for these meals.</p>' : Object.entries(groups).map(([aisle, lines]) => `<section class="aisle"><h3>${aisle}</h3><ul class="lined-list">${lines.map(basketLine).join('')}</ul></section>`).join('')}
      ${reliesOnFirstDelivery ? `<p class="notice carry-notice">This basket uses some ingredients from delivery 1.${calculated.orders[0].minimumGap ? ' Review delivery 1 because it is below the minimum.' : ''}</p>` : ''}
      ${basket.covered.length ? `<details class="covered"><summary>Already covered <span>${basket.covered.length}</span></summary><ul class="lined-list">${basket.covered.map(({ id, amount, fromPantry, fromPrevious }) => `<li><span>${escape(ingredients[id].name)}<small>${fromPrevious ? `${quantity(fromPrevious, ingredients[id].unit)} from delivery 1${fromPantry ? ` and ${quantity(fromPantry, ingredients[id].unit)} from pantry` : ''}` : 'From pantry'}</small></span><strong>${quantity(amount, ingredients[id].unit)}</strong></li>`).join('')}</ul></details>` : ''}
      <section class="aisle extras"><h3>Other groceries</h3>
      ${basket.extras.length ? `<ul class="lined-list">${basket.extras.map((extra, n) => `<li class="extra-line"><span><strong>${escape(extra.name)}</strong><small>${pounds(extra.cost)}</small></span><a href="${escape(extraLink(basket.retailer, extra))}" target="_blank" rel="noopener noreferrer">Shop ↗</a><button type="button" class="text-button subtle" data-remove-extra="${n}">Remove<span class="sr-only"> ${escape(extra.name)}</span></button></li>`).join('')}</ul>` : ''}
      <form class="form-line" id="extra-form"><div class="form-field"><label for="extra-name">Item</label><input id="extra-name" maxlength="95" placeholder="e.g. 2 pints of milk" required></div><div class="form-field"><label for="extra-price">Est. price (£)</label><input id="extra-price" type="number" min="0.01" max="999" step="0.01" placeholder="0.00" required></div><button type="submit" class="button secondary">Add item</button></form></section>
    </section>
    <aside class="overview basket-review" aria-labelledby="review-title">
      <div class="shop-box"><h2 id="review-title">Choose a retailer</h2>
        <fieldset class="retailer-choices"><legend class="sr-only">Retailer for this delivery</legend>${Object.keys(retailers).map(key => retailerChoice(plan, index, key)).join('')}</fieldset>
        <label class="preference"><input type="checkbox" id="prefer-marks" ${plan.preferMarks ? 'checked' : ''}> Use quality preferences</label>${preferenceSummary()}
        <dl class="costs"><div><dt>Groceries</dt><dd>${pounds(basket.subtotal)}</dd></div>
          <div><dt><label for="slot-fee">Estimated slot fee</label></dt><dd>${basket.hasItems ? `<form class="fee-field" id="slot-form"><span aria-hidden="true">£</span> <input id="slot-fee" type="number" min="0" max="30" step="0.01" value="${(plan.fees[index][basket.retailer] / 100).toFixed(2)}" required><button type="submit" class="text-button">Apply</button></form>` : pounds(0)}</dd></div>
          ${basket.smallFee ? `<div><dt>Small-order fee</dt><dd>${pounds(basket.smallFee)}</dd></div>` : ''}
          <div class="summary-total"><dt>Estimated total</dt><dd><strong>${pounds(basket.total)}</strong></dd></div></dl>
        ${basket.minimumGap ? `<p class="notice">${shop.name} needs ${pounds(shop.minimum)} in groceries for delivery. This basket is ${pounds(basket.minimumGap)} short.</p>` : ''}
        <p class="muted">Prices and pack sizes are examples. Confirm stock, substitutions and your slot at checkout.</p>
        <div class="review-actions">
          ${transferEnabled && basket.hasItems ? '<button type="button" class="button primary full" data-action="transfer">Create basket review link <span aria-hidden="true">↗</span></button>' : ''}
          <a class="button ${transferEnabled && basket.hasItems ? 'secondary' : 'primary'} full" href="${shop.home}" target="_blank" rel="noopener noreferrer">Open ${shop.name} <span aria-hidden="true">↗</span></a>
        </div>
        ${transferEnabled ? '<div id="transfer-result" aria-live="polite"></div>' : '<p class="muted transfer-status">Use item links or copy the list. Samsung Food transfer needs a configured API token.</p>'}
      </div>
    </aside>
  </div>`;
}

function render(focusSelector) {
  const { page, index } = where();
  const plan = activePlan();
  const calculated = planFor(plan);
  for (const item of document.querySelectorAll('[data-nav]')) {
    if (item.dataset.nav === page) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  main.innerHTML = page === 'pantry' ? pantryPage(calculated) : page === 'basket' ? basketPage(plan, calculated, index) : menuPage(plan, calculated);
  if (focusSelector) main.querySelector(focusSelector)?.focus({ preventScroll: true });
}

function openRecipe(id, trigger) {
  const recipe = findRecipe(id);
  dialogTrigger = trigger;
  dialog.innerHTML = `<div class="dialog-header"><span class="meal-meta"><span>${recipe.minutes} min</span><span>Serves 4</span></span>
    <button type="button" class="close-dialog" data-close aria-label="Close recipe">×</button></div>
    <h2 id="detail-title">${escape(recipe.name)}</h2>${originMark(recipe)}<p>${escape(recipe.side)}</p>${photo(recipe)}
    ${recipe.prepNote ? `<p class="recipe-prep"><strong>${escape(recipe.prepNote)}</strong></p>` : ''}
    ${recipe.fibre ? `<h3>Fibre sources</h3><p class="muted">${escape(recipe.fibre)}</p>` : ''}
    <h3>Ingredients</h3><ul class="recipe-ingredients">${Object.entries(recipe.needs).map(([key, amount]) => `<li><span>${escape(ingredients[key].name)}</span><strong>${quantity(amount, ingredients[key].unit)}</strong></li>`).join('')}</ul>
    <h3>Method</h3><ol class="recipe-steps">${recipe.steps.map(step => `<li>${methodStep(step)}</li>`).join('')}</ol>
    ${recipe.inspiration ? `<p class="recipe-inspiration">${recipe.classic ? 'Tradition and method from' : 'Inspired by'} <a href="${escape(recipe.inspiration.url)}" target="_blank" rel="noopener noreferrer">${escape(recipe.inspiration.name)}</a>.</p>` : ''}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}

function recipeChoices(options, position, action) {
  return `<ul class="swap-list">${options.map(({ recipe, target }) => `
    <li data-country="${recipe.country ?? ''}"><button type="button" data-${action}="${target}" data-position="${position}">
      ${photo(recipe)}
      <span class="swap-copy"><strong>${escape(recipe.name)}</strong>
        <small class="swap-meta">${originMark(recipe)} <span aria-hidden="true">·</span> ${recipe.minutes} min</small>
        <small>${escape(recipe.side)}</small></span>
    </button></li>`).join('')}</ul>`;
}

function swapGroup(label, key, options, position) {
  if (!options.length) return '';
  return `<section class="swap-group" data-group="${key}"><h3>${label}</h3>${recipeChoices(options.map(recipe => ({ recipe, target: recipe.id })), position, 'replace')}</section>`;
}

function openSwap(position, trigger) {
  const plan = activePlan();
  const options = recipes.filter(recipe => !plan.meals.includes(recipe.id));
  const countries = Object.entries(recipeCountries)
    .filter(([code]) => options.some(recipe => recipe.country === code))
    .sort(([, a], [, b]) => a.name.localeCompare(b.name));
  dialogTrigger = trigger;
  dialog.innerHTML = `<div class="dialog-header"><h2 id="detail-title">Swap dinner</h2><button type="button" class="close-dialog" data-close aria-label="Close swap">×</button></div>
    <p>Replace ${escape(findRecipe(plan.meals[position]).name)} with one of these meals for four.</p>
    <div class="swap-filter"><label for="swap-filter">Show recipes</label><select id="swap-filter">
      <option value="all">All recipes</option>${options.some(recipe => recipe.classic) ? '<option value="classics">Classic dishes</option>' : ''}
      <optgroup label="Country">${countries.map(([code, info]) => `<option value="${code}">${escape(info.name)}</option>`).join('')}</optgroup>
    </select></div>
    ${swapGroup('Classic dishes', 'classics', options.filter(recipe => recipe.classic), position)}
    ${swapGroup('International adaptations', 'adaptations', options.filter(recipe => recipe.cuisine), position)}
    ${swapGroup('Fibre-focused dinners', 'fibre', options.filter(recipe => !recipe.classic && !recipe.cuisine && recipe.fibre), position)}
    ${swapGroup('More dinners', 'more', options.filter(recipe => !recipe.classic && !recipe.cuisine && !recipe.fibre), position)}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}

function openMove(position, trigger) {
  const plan = activePlan();
  const destination = position < 2 ? 1 : 0;
  const targets = [destination * 2, destination * 2 + 1];
  const choices = targets.map(target => ({ recipe: findRecipe(plan.meals[target]), target }));
  dialogTrigger = trigger;
  dialog.innerHTML = `<div class="dialog-header"><h2 id="detail-title">Move dinner</h2><button type="button" class="close-dialog" data-close aria-label="Close move">×</button></div>
    <p>Move ${escape(findRecipe(plan.meals[position]).name)} to ${deliveryLabel(plan.days[destination])}. Choose the dinner that will take its place.</p>
    ${recipeChoices(choices, position, 'move-to')}`;
  dialog.showModal();
  dialog.scrollTop = 0;
}

function updatePantryInput() {
  const id = document.querySelector('#pantry-item').value;
  const unit = ingredients[id]?.unit;
  document.querySelector('#pantry-unit').textContent = unit ? `(${unit === 'each' ? 'count' : unit})` : '';
  document.querySelector('#pantry-amount').value = data.pantry[id] ?? '';
}

async function copyBasket(basket) {
  const list = basketList(basket).join('\n');
  try {
    await navigator.clipboard.writeText(list);
    announce('Shopping list copied.');
  } catch {
    dialogTrigger = main.querySelector('[data-action="copy"]');
    dialog.innerHTML = `<div class="dialog-header"><h2 id="detail-title">Copy shopping list</h2><button type="button" class="close-dialog" data-close aria-label="Close shopping list">×</button></div><textarea aria-label="Shopping list" rows="12" readonly>${escape(list)}</textarea>`;
    dialog.showModal();
    dialog.querySelector('textarea').select();
  }
}

async function createReviewLink(button, basket) {
  const outlet = document.querySelector('#transfer-result');
  button.disabled = true;
  outlet.textContent = 'Getting your Samsung Food review link…';
  try {
    const response = await fetch('/api/transfer', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ retailer: basket.retailer, items: transferItems(basket) }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    const link = document.createElement('a');
    link.href = result.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Review matched products in Samsung Food ↗';
    outlet.replaceChildren(link);
  } catch (error) {
    outlet.textContent = error.message || 'Basket transfer could not finish.';
  } finally {
    button.disabled = false;
  }
}

function changeAndRender(selector) {
  persist();
  render(selector);
}

main.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const info = button.dataset;
  const plan = activePlan();
  const { index } = where();
  if (info.recipe) return openRecipe(info.recipe, button);
  if (info.swap !== undefined) return openSwap(Number(info.swap), button);
  if (info.move !== undefined) return openMove(Number(info.move), button);
  if (info.week !== undefined) {
    data.week = addDays(data.week, Number(info.week));
    const address = new URL(location.href);
    address.searchParams.set('week', data.week);
    history.replaceState(null, '', address);
    return changeAndRender(`[data-week="${info.week}"]`);
  }
  if (info.editStock) {
    document.querySelector('#pantry-item').value = info.editStock;
    updatePantryInput();
    return document.querySelector('#pantry-amount').focus();
  }
  if (info.editPreference) {
    document.querySelector('#preference-item').value = info.editPreference;
    showPreference(info.editPreference);
    return document.querySelector('#preference-item').focus();
  }
  if (info.removePreference) {
    delete ownPreferences()[info.removePreference];
    changeAndRender('#preference-item');
    return announce('This ingredient now follows the preferences for all ingredients.');
  }
  if (info.removeStock) {
    delete data.pantry[info.removeStock];
    data.exampleIds = data.exampleIds.filter(id => id !== info.removeStock);
    changeAndRender('#pantry-item');
    return announce('Ingredient removed from the pantry.');
  }
  if (info.removeExtra !== undefined) {
    plan.extras[index].splice(Number(info.removeExtra), 1);
    changeAndRender('#extra-name');
    return announce('Item removed from the basket.');
  }
  if (info.action === 'refresh') {
    plan.revision += 1;
    plan.meals = menuFor(data.week, plan.revision);
    changeAndRender('[data-action="refresh"]');
    return announce('New menu ready.');
  }
  if (info.action === 'clear-example') {
    for (const id of data.exampleIds) delete data.pantry[id];
    data.exampleIds = [];
    changeAndRender('#pantry-item');
    return announce('Example quantities cleared.');
  }
  if (info.action === 'copy' || info.action === 'transfer') {
    const basket = planFor(plan).orders[index];
    if (info.action === 'copy') return copyBasket(basket);
    return createReviewLink(button, basket);
  }
});

main.addEventListener('change', event => {
  const field = event.target;
  const plan = activePlan();
  const { index } = where();
  if (field.id === 'pantry-item') return updatePantryInput();
  if (field.id === 'preference-item') return showPreference(field.value);
  if (field.name === 'all-mark') {
    ownPreferences()['*'] = [...document.querySelectorAll('input[name="all-mark"]:checked')].map(box => box.value);
    changeAndRender(`input[name="all-mark"][value="${field.value}"]`);
    return announce('Quality preferences saved.');
  }
  if (field.dataset.day !== undefined) {
    plan.days[Number(field.dataset.day)] = Number(field.value);
    return changeAndRender(`[data-day="${field.dataset.day}"]`);
  }
  if (field.dataset.retailer !== undefined) {
    plan.shops[index] = field.value;
    return changeAndRender(`[data-retailer="${index}"][value="${field.value}"]`);
  }
  if (field.id === 'prefer-marks') {
    plan.preferMarks = field.checked;
    return changeAndRender('#prefer-marks');
  }
});

main.addEventListener('submit', event => {
  event.preventDefault();
  if (event.target.id === 'pantry-form') {
    const id = document.querySelector('#pantry-item').value;
    data.pantry[id] = document.querySelector('#pantry-amount').valueAsNumber;
    data.exampleIds = data.exampleIds.filter(exampleId => exampleId !== id);
    changeAndRender('#pantry-item');
    return announce('Pantry quantity saved.');
  }
  if (event.target.id === 'preference-form') {
    const id = document.querySelector('#preference-item').value;
    ownPreferences()[id] = [...document.querySelectorAll('input[name="item-mark"]:checked')].map(box => box.value);
    changeAndRender('#preference-item');
    return announce(`Quality preferences saved for ${ingredients[id].name}.`);
  }
  if (event.target.id === 'extra-form') {
    const { index } = where();
    const name = document.querySelector('#extra-name').value.trim();
    if (!name) return announce('Enter the item you want to add.');
    const extras = activePlan().extras[index];
    if (extras.length >= 25) return announce('This delivery already has 25 extra items.');
    const cost = Math.round(document.querySelector('#extra-price').valueAsNumber * 100);
    extras.push({ name, cost });
    changeAndRender('#extra-name');
    return announce('Item added to the basket.');
  }
  if (event.target.id === 'slot-form') {
    const { index } = where();
    const plan = activePlan();
    plan.fees[index][plan.shops[index]] = Math.round(document.querySelector('#slot-fee').valueAsNumber * 100);
    changeAndRender('#slot-form button');
    return announce('Estimated slot fee updated.');
  }
});

dialog.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (event.target === dialog || button?.hasAttribute('data-close')) return dialog.close();
  if (button?.dataset.moveTo !== undefined) {
    const from = Number(button.dataset.position);
    const to = Number(button.dataset.moveTo);
    const { meals } = activePlan();
    [meals[from], meals[to]] = [meals[to], meals[from]];
    dialog.close();
    changeAndRender(`[data-move="${to}"]`);
    return announce('Dinner moved and both baskets updated.');
  }
  if (button?.dataset.replace) {
    const position = Number(button.dataset.position);
    activePlan().meals[position] = button.dataset.replace;
    dialog.close();
    changeAndRender(`[data-swap="${position}"]`);
    announce('Dinner swapped and basket updated.');
  }
});

dialog.addEventListener('change', event => {
  if (event.target.id !== 'swap-filter') return;
  const selection = event.target.value;
  for (const section of dialog.querySelectorAll('[data-group]')) {
    const choices = [...section.querySelectorAll('[data-country]')];
    for (const choice of choices) {
      choice.hidden = selection !== 'all' && selection !== section.dataset.group && selection !== choice.dataset.country;
    }
    section.hidden = choices.every(choice => choice.hidden);
  }
});

dialog.addEventListener('close', () => {
  if (dialogTrigger?.isConnected) dialogTrigger.focus();
});

window.addEventListener('hashchange', () => {
  if (location.hash === '#main') return;
  render();
  main.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
});

render();
refreshHousehold();
setInterval(() => { if (document.visibilityState === 'visible') refreshHousehold(); }, 30_000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshHousehold(); });
fetch('/api/config').then(response => response.json()).then(config => {
  transferEnabled = config.transfer;
  if (transferEnabled && where().page === 'basket') render();
}).catch(() => {});
