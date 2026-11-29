# Glossary

The words Home Dinners uses, and what each one means in the code, the database and the page. Use these words with these meanings in code, tests, commit messages and the interface. When the code and this file disagree, raise it with the maintainer instead of quietly picking one.

> **Maintained document.** Only the maintainer changes this file, through a pull request. See [ARCHITECTURE.md](ARCHITECTURE.md#changing-this-document).

Each entry gives the term, its meaning, and where it appears in code (`page shape` / `database`).

## Planning

**Household.** The people who share one planner install, one plan and one pantry. There is exactly one household per install.

**Week.** A planning week, named by its Monday as an ISO date (`2026-11-30`). `weeks` key / `weekly_plans.week_start`.

**Starting week.** The week the planner opens on: the next Monday in Europe/London, or today if today is Monday. `startingWeek()`.

**Dinner (meal).** One planned evening meal: a recipe cooked once for the household. The page says *dinner*, and the code says *meal*. Four per week. `plan.meals` / `planned_meals`.

**Menu.** The week's four dinners in order. A new week's menu comes from a fixed rotation of the recipe list. `menuFor()`.

**Revision.** How many times *New menu* has been pressed for a week. Each press moves the rotation on by three recipes. `plan.revision`.

**Swap dinner.** Replace one dinner with another recipe chosen by the user.

**Move dinner.** Move a dinner to the other delivery, swapping places with a dinner there.

**Delivery.** One of a week's two grocery orders. Each delivery brings the food for two dinners: delivery 1 for dinners 1–2, and delivery 2 for dinners 3–4. `plan.days` index / `delivery_slots.slot_number` (1 or 2).

**Planning day.** The weekday a delivery arrives, as an offset from Monday (0 = Monday). It defaults to Monday and Thursday. `plan.days`.

**Shop (retailer for a delivery).** The retailer chosen for one delivery. `plan.shops`.

**Use quality preferences.** A week setting. When it is on, pack choice applies the household's quality preferences. When it is off, the cheapest packs win. The page and code before quality marks called this *Prefer M&S*. `plan.preferMarks`.

## Food and stock

**Ingredient.** Something a recipe needs, measured in a single unit. Identified by a code such as `chicken`. `ingredients` / `ingredients.code`.

**Unit.** `g`, `ml` or `each`. Every amount of an ingredient uses that ingredient's unit.

**Need.** The amount of an ingredient a recipe or a delivery requires. `recipe.needs` / `recipe_ingredients.amount`, `basket_requirements.needed_amount`.

**Pantry (on hand).** Ingredient amounts the household already has at home. Planning uses the pantry before buying anything. `pantry` / `pantry_stock`.

**Example stock.** Pantry rows filled in with sample amounts for a new household. They stay marked as examples until the user edits them or presses *Clear example*. `exampleIds`.

**Keeps (carry).** An ingredient that lasts from one delivery to the next, such as lemons, onions or potatoes. Spare amounts of these are carried forward, and spare amounts of anything else are treated as waste. `ingredient.carry` / `can_carry_between_deliveries`.

**Carried over (from the earlier delivery).** Spare food from delivery 1 that covers a need in delivery 2. `fromPrevious` / `from_previous_delivery`.

**Already covered.** The part of a delivery's needs met from the pantry or carried over, so nothing is bought for it. `basket.covered`.

**Projected leftovers.** Food expected to remain after the week, counting only ingredients that keep. `remaining`.

## Retailers and products

**Retailer.** A grocery business, such as Ocado or Tesco. `retailers`.

**Storefront.** A place to check out with a retailer. Usually the same as the retailer, but one retailer can have several, such as Morrisons on Amazon. Products, prices and baskets belong to a storefront. `storefronts`.

**Product.** One item a storefront sells, identified by its SKU. `products`.

**SKU.** The storefront's own product identifier, usually taken from the product URL.

**Pack (offer).** A product as the planner sees it for one ingredient: size in the ingredient's unit, price, title, link and its quality marks. `ingredient.offers[retailer][]` / `ingredient_products` joined to `products`. In the page shape *offer* means a pack. In the database, `product_observations.offers` means retailer promotions. Do not confuse the two.

**Usable amount per pack.** How much of the ingredient one pack supplies, which can differ from the label (bones, drained weight). `size` / `usable_amount_per_pack`.

**Quality mark.** A fixed, named claim a product carries, such as *Organic*, *Free range*, *British* or *M&S*. Marks come from one shared list. A product has any number of them, and an import file must name them explicitly. Only the brand-to-range rule (M&S → `ms`) is applied automatically. `offer.marks` / `quality_marks`, `product_quality_marks`.

**Mark kind.** What a mark is about. *Range*: a retailer's own tier, such as M&S or Tesco Finest. *Certification*: an independent scheme, such as Organic, Fairtrade or MSC. *Welfare*: animal welfare, such as Free range or RSPCA Assured. *Origin*: where the food comes from, such as British. *Dietary*: suitability, such as Vegan. `quality_marks.kind`.

**Quality preferences.** The household's wanted marks: one list for all ingredients, plus optional lists for single ingredients that replace it. An empty list for an ingredient means no preference for it. The default is *M&S* for all ingredients, which matches the planner's behaviour before quality marks. `markPreferences` (`'*'` for all ingredients).

**Premium.** The older name for the *M&S* range mark (`ms`). Do not use it in new code.

**Example pack.** A built-in pack with an illustrative price, recorded as a `manual` observation. It is hidden for an ingredient once that storefront has observed packs for it.

**Observation.** A dated record of what a storefront showed: price, availability, promotions and shelf life. It is either a *listing* observation (the product page) or tied to a delivery option. Observations are only ever added. `product_observations`, `latest_product_observations`.

**Life (shelf life).** A retailer's guaranteed minimum shelf life on delivery, such as Ocado's "Life 4d+". It is stored as the label plus days, not counting delivery day. `life`, `lifeDays` / `life_label`, `life_days`.

**Import file.** A JSON file of observed products for one storefront, under `db/imports/`, loaded with `npm run db:import`.

## Baskets and money

**Basket (trolley).** What to buy from one shop for one delivery: lines, extras and fees. The page says *basket*, and Ocado calls it a *trolley*. `makePlan().orders[]` / `baskets`.

**Line.** One ingredient in a basket: how much is missing and the pack chosen to cover it. `basket.lines`.

**Extra (other groceries).** A non-recipe item added to a delivery by hand, with an estimated cost. `plan.extras`.

**Shopping list.** The basket written out as text to copy into a retailer's site. `basketList()`.

**Slot fee (delivery fee).** The estimated charge for the delivery slot, set per delivery and per retailer. `plan.fees` / `delivery_fee_pence`.

**Minimum order.** The smallest grocery subtotal a retailer accepts. *Minimum gap* is how far below it the basket is. `minimum`, `minimumGap`.

**Small-order fee.** A charge for baskets under a threshold, which is inclusive at Ocado and exclusive at Tesco. `smallOrderFee`, `smallOrderAt`, `inclusive`.

**Subtotal / total.** The subtotal is packs plus extras. The total is subtotal plus slot fee plus small-order fee. All money is integer pence. `pounds()` formats it for display only.

**Basket scenario.** A stored set of baskets for one week, one per delivery, kept for comparison. The schema defines it, but the pages do not write it yet. `basket_scenarios`.

**Basket transfer.** Sending a basket's ingredients to Samsung Food (Whisk) as a shopping list that the user can then push to a retailer. Needs `WHISK_API_TOKEN`. `POST /api/transfer`.

## System

**Catalogue.** Ingredients, recipes and packs together, in the *page shape* `{ ingredients, recipes }`. It comes from Postgres, or from the built-in catalogue when the database is unavailable.

**Built-in catalogue.** The catalogue in `public/catalogue.mjs` and `public/classics.mjs`. It seeds the database and is the offline fallback.

**Household state (household plan).** The shared document `{ weeks, pantry, exampleIds, markPreferences? }`, stored in `household_state` with a version. Defined by `validState`.

**Version.** The household state's save counter. A save names the version it started from. A mismatch is a *conflict*, and the server answers `409` with the current copy.

**Store.** Where the server keeps household state. `databaseStore()` is the default, and `fileStore()` is used when `HOME_COOKING_STATE` is set.

**Maintainer.** The repository owner, who reviews and merges pull requests and alone changes `ARCHITECTURE.md` and `GLOSSARY.md`.
