# Home Dinners

Home Dinners plans four dinners a week for a household of four and turns them into grocery lists for two deliveries from Ocado or Tesco. It combines ingredients across meals, subtracts what is already in your pantry, reuses partly used packs, and flags each shop's minimum order. Every phone and laptop on your home network sees the same plan.

It runs on one computer in your home. There are no accounts and nothing is sent to the internet, except an optional basket hand-off to Samsung Food. You still choose the delivery slot and pay at the retailer yourself.

## Install for your household

You need a computer that stays on while the household plans, such as a desktop, a home server or a Raspberry Pi 4, with [Docker](https://docs.docker.com/get-docker/) and Docker Compose v2 installed.

```sh
git clone https://github.com/byapparov/home-dinners.git
cd home-dinners
docker compose up -d --wait
```

The first start downloads Postgres and builds the planner, which takes a few minutes. Open [http://localhost:3005](http://localhost:3005) on that computer to check it works.

### Open it on other devices

Find the computer's address on your home network:

| System | Command | Example |
|---|---|---|
| Linux | `hostname -I` | `192.168.1.50` |
| macOS | `ipconfig getifaddr en0` | `192.168.1.50` |
| Windows | `ipconfig`, then the IPv4 address of your Wi-Fi or Ethernet adapter | `192.168.1.50` |

Phones and laptops on the same Wi-Fi then open `http://192.168.1.50:3005`, using your address. Add it to their home screens for quick access. Your router may give the computer a different address later, so reserve its address in the router's settings. If the page does not load on other devices, allow port 3005 through the computer's firewall.

Everyone shares one plan and pantry. Open pages pick up other people's changes within 30 seconds, or as soon as you return to the tab. If two people change the plan at the same moment, the second person sees a message and their screen shows the newer plan, so they can make their change again. Each device remembers which week it is looking at and keeps a copy of the plan for when the computer is off.

> [!WARNING]
> There is no sign-in. Anyone on your home network can view and change the plan. Do not expose port 3005 to the internet.

### Settings

Put settings in a `.env` file next to `compose.yaml`, then run `docker compose up -d --wait` again.

| Setting | Default | Purpose |
|---|---|---|
| `HOME_COOKING_BIND` | `0.0.0.0` | Address the planner listens on. `127.0.0.1` limits it to this computer. |
| `HOME_COOKING_PORT` | `3005` | Port for the planner. |
| `HOME_COOKING_DB_PASSWORD` | `home_cooking` | Database password. Set it before the first start, because it is fixed when the database is created. The database only listens on this computer. |
| `HOME_COOKING_DB_PORT` | `54329` | Port for database tools on this computer. |
| `WHISK_API_TOKEN` | not set | Enables the [Samsung Food basket transfer](#samsung-food-basket-transfer). |

### Start on boot, update and back up

Docker restarts the planner and its database after a crash or reboot, unless you stop them with `docker compose stop`. Make sure Docker itself starts on boot. On Linux, run `sudo systemctl enable docker`. On macOS and Windows, turn on **Start Docker Desktop when you sign in**.

To update, run this in the `home-dinners` folder. Each start applies any database changes and refreshes the bundled recipes, and keeps your plan and pantry.

```sh
git pull
docker compose up -d --build --wait
```

To back up the plan, pantry and prices, and to restore them into a new install:

```sh
docker compose exec -T db pg_dump --clean --if-exists -U home_cooking -d home_cooking > home-dinners-backup.sql
docker compose exec -T db psql -X -q -o /dev/null -U home_cooking -d home_cooking < home-dinners-backup.sql
```

A restore replaces everything in the database with the backup. Afterwards, run `docker compose restart app`. To remove everything, including the saved plan, run `docker compose down -v`.

## Plan a week

1. Open **Weekly menu**. Pick the week and two planning days. Use **Swap** to choose a different recipe, or **Move** to exchange a dinner with one in the other delivery. Open a meal for its ingredients and method.
2. Open **Pantry**. Replace the example amounts with the ingredients you have. The planner draws down pantry quantities across both deliveries and carries suitable surplus from delivery 1 into delivery 2. Update the pantry with what you actually have before planning a later week. Under **Quality preferences**, choose the marks you want, such as Organic, Free range or British. You can choose them for all ingredients, or for one ingredient instead. Packs with those marks are chosen first. When a shop has none, the cheapest pack is used. The default is M&S.
3. Open **Baskets**. Compare Tesco and Ocado for each delivery, adjust the estimated slot fee, and add other groceries you already need. Each pack shows its quality marks. Turn off **Use quality preferences** to see the cheapest packs instead. Copy the list or open individual items at the retailer. Choose the actual delivery slot, verify substitutions and complete checkout at the store.

The catalogue includes example pack sizes and prices. The basket flags Ocado’s £40 minimum and £1 small-order charge at £75 or less, and Tesco’s £5 charge below £50. Store prices, delivery fees, eligibility, and availability can change. [Ocado minimum spend](https://ocadoosp.zendesk.com/hc/en-us/articles/6756622218514-What-is-the-minimum-spend) · [Ocado small-order charge](https://ocadoosp.zendesk.com/hc/en-us/articles/20146858931356-What-is-a-small-order-charge) · [Tesco minimum basket](https://www.tesco.com/help/pages/online-grocery-faqs/delivery-and-collection-basics/minimum-order-value)

## Samsung Food basket transfer

Get Whisk Graph API access and add `WHISK_API_TOKEN=<your token>` to the `.env` file, then run `docker compose up -d --wait`. When running from source, load it with `node --env-file=.env server.mjs`.

Select a retailer and choose **Create basket review link**. The server sends that delivery’s missing ingredients and any groceries you added to Samsung Food. You review the matched products there, then follow through to the retailer. The token stays on the server. [Whisk transfer documentation](https://docs.whisk.com/shopping-list-mobile-api/overview)

## Development

### Run from source

Use Node.js 20 or later. Start the database with Docker, then the planner with Node.

```sh
npm install
docker compose up -d --wait db
docker compose exec -T db psql -X -U home_cooking -d home_cooking -f /db/migrate.sql
npm run db:seed
npm start
```

Open [http://127.0.0.1:3005](http://127.0.0.1:3005). `HOME_COOKING_HOST` sets the addresses to listen on. Separate several with commas, such as `HOME_COOKING_HOST=127.0.0.1,192.168.1.50 npm start`. If another program uses port 3005 on `127.0.0.1`, use a separate loopback address such as `127.0.0.75`. An address that is not up yet is retried every 15 seconds without stopping the others. Set `HOME_COOKING_STATE=data/household.json` to keep the household plan in a file instead of the database.

To run the source checkout as a service instead of in Docker, edit the path and addresses in [deploy/home-dinners.service](deploy/home-dinners.service), then install it as a systemd user service:

```sh
cp deploy/home-dinners.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now home-dinners.service
loginctl enable-linger "$USER"   # start at boot, before anyone logs in
```

### Database

Connect from the host at `127.0.0.1:54329` using `home_cooking` as the database, user and default password. Migrations live in [db/migrations](db/migrations) and can be rerun.

The `home_cooking` schema seeds Ocado, Tesco, Waitrose, Amazon Fresh, and Morrisons on Amazon as checkout storefronts. It has tables for recipes, pantry stock, retailer SKUs, usable amounts per pack, dated prices and availability, and delivery quotes. A weekly basket scenario records one trolley per planned delivery, including the quantities covered by the pantry or the earlier delivery. `latest_product_observations`, `basket_coverage`, and `basket_totals` expose the data for comparison. A listing observation and a delivery-slot observation have separate scopes. An unknown price or fee leaves the relevant total unknown.

Prices use integer pence. Ingredient amounts use grams, millilitres, or counts. Planning dates are local calendar dates, while observations and quoted slot times are stored as timestamps with time zones.

The planner reads its recipes, ingredients, retailer packs and latest listing prices from this database through `GET /api/catalogue`. If the database is unavailable, the pages fall back to the recipes built into `public/catalogue.mjs`. `npm run db:seed` copies those built-in recipes, packs and example prices into the database. Rerun it after editing them: it updates rows in place, keeps recipe and pack order, and records a new price only when a price has changed. Set `HOME_COOKING_DATABASE_URL` to use another database. [Catalogue schema](db/migrations/001_catalogue.sql) · [Page fields](db/migrations/002_catalogue_pages.sql) · [Shelf life](db/migrations/003_product_life.sql) · [Household plan](db/migrations/004_household_state.sql) · [Quality marks](db/migrations/005_quality_marks.sql)

The household plan is one versioned row in `household_state`. A save names the version it started from, so a browser with an older copy cannot overwrite a newer one. `npm run db:import-household -- data/household.json` moves a plan saved by an earlier file-based version into the database, keeping its version. It leaves an existing database copy alone unless you add `--replace`.

### Import retailer products

`npm run db:import -- <file>` loads products seen on a retailer's site: pack size, price, the guaranteed shelf life and the planner ingredient each pack supplies. The file format is described at the top of [db/products.mjs](db/products.mjs), and [db/imports/ocado-2026-11-28.json](db/imports/ocado-2026-11-28.json) is an example with 22 Ocado products. Each import is one transaction and can be rerun without adding duplicate observations. Once a shop has imported packs for an ingredient, the planner offers only those, not the built-in example packs with illustrative prices. Reseeding keeps imported packs. Ocado's LIFE label, such as `4d+`, is stored with each price observation as a label and a minimum number of days. Week and month labels count as 7 and 30 days. The basket shows the label next to each pack. List each product's quality marks in `marks` using their codes, such as `["organic", "british"]`. The codes are listed in `qualityMarks` in [public/catalogue.mjs](public/catalogue.mjs). Give only marks the retailer states. An import replaces a product's earlier marks, and an unknown code stops the import. M&S-branded products also get the `ms` mark.

In the Docker install, run imports inside the planner container, for example `docker compose exec app node db/import-products.mjs db/imports/ocado-2026-11-28.json`.

To verify the schema with temporary data, run the smoke test against the local database.

```sh
docker compose exec -T db psql -X -U home_cooking -d home_cooking -f /db/smoke.sql
```

### Checks

```sh
npm test
```

The database tests run against the local Compose database inside transactions that are rolled back, and are skipped when it is not running. The transfer tests use a mock Whisk response. The live transfer needs a valid API token.

## Recipe and image sources

Mindful Chef’s family meal ideas inspired the original recipes. Poultry cooking temperatures follow Food Standards Agency guidance. [Mindful Chef](https://www.mindfulchef.com/blog/4-week-family-meal-plan) · [Food Standards Agency](https://www.food.gov.uk/safety-hygiene/cooking-your-food)

Choose **Swap** on a dinner card to see the fibre-focused recipes. These dinners draw on NHS and British Dietetic Association guidance to include fibre from different foods such as pulses, wholegrains and vegetables. Each recipe shows its main fibre sources. [NHS fibre guidance](https://www.nhs.uk/live-well/eat-well/digestive-health/how-to-get-more-fibre-into-your-diet/) · [British Dietetic Association](https://www.bda.uk.com/resource/fibre.html) · [NHS family dinner ideas](https://www.nhs.uk/healthier-families/recipes/dinner/)

**Classic dishes** appears first in **Swap**. Use **Show recipes** to filter by country. Flags identify the culinary tradition represented by the recipe. House recipes and regional adaptations such as shakshuka use a neutral flag and a text label. [Smithsonian food heritage notes](https://ssec.si.edu/sites/default/files/other/globalgoals/Food/Food-Part5-.pdf)

The classics retain their defining methods. Dal tadka finishes with spices tempered in ghee, Pakistani chana pulao steams covered, and Japanese miso soup adds miso to dashi off the heat. The recipe cards link to their sources. [Swasthi’s toor dal](https://www.indianhealthyrecipes.com/toor-dal-arhar-dal/) · [Pakistan Eats’ chana pulao](https://www.pakistaneats.com/recipes/chana-pulao-chickpea-pilaf/) · [Just One Cookbook’s miso soup](https://www.justonecookbook.com/homemade-miso-soup/)

The recipe photos were created with the built-in image generation tool. [Weeknight meals](public/images/weeknight-meals.webp) · [More weeknight meals](public/images/more-weeknight-meals.webp) · [Fibre-focused dinners](public/images/fibre-dinners.webp) · [More fibre-focused dinners](public/images/more-fibre-dinners.webp) · [International dinners](public/images/international-dinners.webp) · [Lemon chicken with white rice](public/images/lemon-chicken-white-rice.webp) · [Classic dinners](public/images/classic-dinners.webp) · [Asian classic dinners](public/images/asian-classic-dinners.webp) · [Classic Asian soups](public/images/classic-asian-soups.webp)

<details>
<summary>Weeknight meals image prompt</summary>

`Photorealistic editorial food photography for a British home cooking weekly meal planner. Produce one LANDSCAPE 3:2 image perfectly divided into a clean 2 by 2 grid of four separate edge-to-edge equally-sized horizontal photos, absolutely no gutters, no margins, no lettering, no borders, no transition across the central seams. Each dish centered individually within its own quadrant, art directed with daylight shadows. TOP LEFT: lemon and smoked paprika roast chicken breast with golden edges, tenderstem broccoli and brown rice on a light ivory handmade plate on natural white linen; visible charred lemon. TOP RIGHT: bowl of crisp roasted chickpeas, red peppers, small chunks of sweet potato and brown rice drizzled with white lemon yoghurt, with a little green herb garnish, a warm stone surface. BOTTOM LEFT: roasted paprika salmon fillet with golden baby potatoes and bright green beans, dark ceramic plate on muted grey linen. BOTTOM RIGHT: a bowl of rich tomato and red lentil wholewheat rigatoni with wilted spinach and pepper, warm ivory ceramic on olive-grey surface. Carefully compose all food centred and readily recognisable in each individual crop, showcase natural hot delicious texture and everyday portions. Restrained colour grading with olive greens, natural creams, lemon yellow and rich tomato tones. Close 3/4 overhead magazine cookbook view. No human figures, no words, no logos, no type, no packaging.`

</details>

<details>
<summary>More weeknight meals image prompt</summary>

`Photorealistic cookbook food photography for a British meal planner, one LANDSCAPE 3:2 contact sheet of four separate equally sized horizontal photos in a 2 by 2 grid with no gutters, no text, no margins and perfectly straight seams. Centre each dish individually in its quadrant. TOP LEFT: roasted white cod with a rich cherry tomato and cannellini bean stew with spinach, in a cream bowl. TOP RIGHT: deep golden oven-roasted paprika chicken thighs with red peppers, carrots and quinoa, on cream ceramic. BOTTOM LEFT: a shallow bowl of roasted broccoli and chickpeas tossed with wholewheat pasta, lemon zest and drizzled Greek-style yoghurt. BOTTOM RIGHT: fresh smoky salmon and brown rice bowl with sweet potato chunks, broccoli and lemon yoghurt sauce. Natural everyday portions. Warm daylight shadows from the left, soft ivory linen, sage-grey and subtle stone surfaces, realistic food texture, editorial close 3/4 overhead. No people, words, logos, packaging, frames or decoration.`

</details>

<details>
<summary>Fibre-focused dinners image prompts</summary>

`Photorealistic editorial British home-cooking cookbook photography, 1536x1024 landscape contact sheet divided into exactly two equal columns and two equal rows, perfectly straight split at midpoint, zero gutters and zero borders. Four independent meals styled in homeware on muted olive or natural linen backgrounds, everyday portions, warm window light, sharp natural textures. In each of the four rectangles, center the meal independently, top-down or near overhead, important food visible in a wide central crop. TOP LEFT: smoky tomato black bean chilli with roasted orange sweet potato cubes, red peppers and brown rice in a shallow ivory bowl, a spoonful of white plain yoghurt. TOP RIGHT: chunky butter bean stew with white butter beans, baby spinach, chopped tomato and carrot in a pale bowl with toasted wholemeal pitta wedges alongside. BOTTOM LEFT: golden boneless skinless chicken thighs over creamy pearl barley with sliced green leeks and chopped carrots, with lemon wedge in a cast iron skillet. BOTTOM RIGHT: roasted salmon on warm green lentils, broccoli and crisp halved baby potatoes on a rustic plate with lemon. No words, people, logos, borders, packaging or watermarks.`

`Photorealistic editorial British home-cooking cookbook photography, 1536x1024 landscape contact sheet divided into exactly two equal columns and two equal rows, perfectly straight split at midpoint, zero gutters and zero borders. Four independent meals styled in homeware on muted olive or warm white linen backgrounds, everyday portions, warm window light, sharp natural textures. In each of the four rectangles, center the meal independently, top-down or near overhead, important food visible in a wide central crop. TOP LEFT: wholewheat pasta with a chunky mushroom and green lentil tomato ragù, grated carrot melted into the sauce, in an ivory shallow bowl. TOP RIGHT: crispy paprika tofu cubes, vibrant green shelled edamame, roasted broccoli and carrots on brown rice, a spoonful of lemon yoghurt, in a modern grey bowl. BOTTOM LEFT: eggs nestled in a deep red tomato, cannellini bean, spinach and red pepper shakshuka with toasted wholemeal pitta wedges alongside. BOTTOM RIGHT: roast cauliflower florets, chickpeas and carrots served over quinoa with a very light lemon yoghurt drizzle, in a warm ceramic bowl. No words, people, logos, borders, packaging or watermarks.`

</details>

<details>
<summary>International dinners and lemon chicken image prompts</summary>

`Photorealistic editorial recipe photos for a British home-cooking app, one 1536 × 1024 landscape contact sheet with exactly four independent images in an equally divided 2 × 2 grid, straight split, no borders or gutters. Center each dish independently, leave enough margin around the main food for wide crops, near overhead view, warm window lighting, olive and cream linen tones and everyday ceramic bowls. TOP LEFT: Moroccan-inspired chickpea and dried apricot stew in a chunky tomato sauce with carrots and spinach, spooned alongside fine wholewheat couscous. TOP RIGHT: Japanese-inspired lacquered soy and ginger salmon with white long-grain rice, vibrant shelled edamame and broccoli, in a light stoneware bowl. BOTTOM LEFT: Indian-inspired chana masala with plump chickpeas, gently wilted spinach and tomatoes, small mound of white rice on the side; food arranged in an earthenware shallow bowl. BOTTOM RIGHT: Greek-inspired charred lemon and oregano chicken skewers next to wholemeal pitta wedges, chopped cucumber, cherry tomato and green lentil salad, and a scoop of plain yoghurt. No labels, text, decoration, people or brands.`

`Photorealistic editorial recipe photograph, 3:2 landscape. Lemon and smoked paprika roasted chicken breast sliced to reveal golden edges on a cream ceramic plate, with vivid green roast broccoli, distinctly bright WHITE cooked long-grain rice, a charred lemon half and a spoonful of plain lemon yoghurt. Compose the food centrally in one plate near overhead on ivory crumpled linen, keep all main ingredients visible inside a central wide crop. Soft natural window light and believable food textures. Warm restrained UK cookbook aesthetic. The rice is plain white rice with no brown grains; show the bright white rice prominently. No text, people, logos, borders or packaging.`

</details>

<details>
<summary>Classic dinner and soup image prompts</summary>

`Photorealistic cookbook editorial photography requested as one LANDSCAPE 1536 × 1024 contact sheet of four independent 3:2 photos in an exactly equal 2 x 2 grid with perfectly straight seams, no gutters, no frames. Center each dish within its own quadrant, keep the defining food in the middle for wide crops. Warm daylight and real everyday food texture, understated linen and stone tablewares matching a British home cooking recipe app. TOP LEFT: traditional Moroccan chicken tagine of tender bone-in chicken thighs, green olives and curved preserved lemon rinds in a glossy pale golden onion sauce with finely chopped parsley and coriander, in a shallow terracotta tagine base with rustic bread near it, no rice or couscous. TOP RIGHT: classic Japanese salmon teriyaki with glossy dark soy-mirin glaze carefully coating a pan-seared salmon fillet, with plump white short-grain rice and simple steamed broccoli on a Japanese ceramic plate, without ginger garnish or edamame. BOTTOM LEFT: Indian dal tadka, a golden yellow toor dal topped with a spoonful of visibly sizzling red dried chilli and brown cumin seeds tempered in ghee, served with white steamed rice in an everyday steel bowl, no cream. BOTTOM RIGHT: Greek fasolada, classic white bean tomato soup with carrots and green celery, golden olive oil droplets and crusty wholemeal bread on the side of the ceramic bowl. No words, hands, logos, package, character, typographic labels or watermarks.`

`Create ONE 1536×1024 landscape image in a perfectly straight 2×2 grid of four equally sized independent cookbook photographs, no gutters or borders. Match editorial home cooking aesthetics, soft side daylight, natural ivory or olive linen, top-down or three-quarter, centered each dish separately for wide crops. TOP LEFT: Pakistani chicken karahi, bone-in chicken pieces in a deeply reduced red tomato masala in a black metal karahi with slender fresh ginger matchsticks and a green chilli, warm naan at the edge. TOP RIGHT: Pakistani chana pulao fluffy white basmati pilaf with cooked chickpeas, a few browned onions and visible whole spices, plain yoghurt and sliced cucumber in small bowls on the side. BOTTOM LEFT: Punjabi rajma chawal, glossy red kidney bean and tomato masala served beside a mound of plain white cooked rice, in a shallow steel bowl. BOTTOM RIGHT: Thai tom kha gai, pale creamy coconut soup with sliced chicken and oyster mushrooms, visible lemongrass stalk and lime leaves, fresh lime wedge and a separate small jasmine rice bowl. Realistic generous dinner portions. No people, text, branding, watermarks or packaging.`

`Create ONE 1536×1024 landscape image in a perfectly straight 2×2 grid of four equally sized independent cookbook photographs, no gutters or borders. Match editorial home cooking aesthetics, soft side daylight, natural ivory or olive linen, top-down or three-quarter, centered each dish separately for wide crops. TOP LEFT: Korean kimchi jjigae in a small black earthenware pot with red kimchi broth and softened napa cabbage kimchi, squares of tofu, thin slices of pork belly and scallions, a smaller bowl of white rice beside. TOP RIGHT: Indonesian soto ayam, clear bright golden turmeric broth, shredded chicken, thin rice vermicelli, white cabbage and a halved hard-boiled egg, fresh lime wedge, in a ceramic bowl, no creamy broth. BOTTOM LEFT: Japanese dinner set with a bowl of light miso soup, delicate tofu cubes and wakame, a crisp salt-grilled mackerel fillet on a rectangular ceramic plate, and a small bowl of steamed short-grain rice. BOTTOM RIGHT: Japanese tonjiru, cloudy beige miso broth with fine pieces of pork belly, sliced orange carrot, translucent daikon and pieces of potato, chopped spring onion on top, with a separate small rice bowl. No people, text, branding, packaging or watermarks.`

</details>

## Licence

[MIT](LICENSE). The fonts are under the SIL Open Font License, included next to each font in [public/fonts](public/fonts).
