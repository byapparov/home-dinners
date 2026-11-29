import { classicRecipes, classicStock } from './classics.mjs';

export const retailers = {
  ocado: { name: 'Ocado', fee: 399, minimum: 4000, smallOrderAt: 7500, smallOrderFee: 100, inclusive: true, home: 'https://www.ocado.com/' },
  tesco: { name: 'Tesco', fee: 350, minimum: 0, smallOrderAt: 5000, smallOrderFee: 500, inclusive: false, home: 'https://www.tesco.com/shop/' },
};

const chickenOcado = 'https://www.ocado.com/products/m-s-british-chicken-breast-fillets/682966011';
const chickenTesco = 'https://www.tesco.com/shop/en-GB/products/294007923';

// The fixed list of quality marks, in display order. See GLOSSARY.md for the kinds.
export const qualityMarks = {
  ms: { kind: 'range', name: 'M&S' },
  'tesco-finest': { kind: 'range', name: 'Tesco Finest' },
  organic: { kind: 'certification', name: 'Organic' },
  fairtrade: { kind: 'certification', name: 'Fairtrade' },
  msc: { kind: 'certification', name: 'MSC certified' },
  'free-range': { kind: 'welfare', name: 'Free range' },
  'rspca-assured': { kind: 'welfare', name: 'RSPCA Assured' },
  'outdoor-bred': { kind: 'welfare', name: 'Outdoor bred' },
  british: { kind: 'origin', name: 'British' },
  vegan: { kind: 'dietary', name: 'Vegan' },
  vegetarian: { kind: 'dietary', name: 'Vegetarian' },
  'gluten-free': { kind: 'dietary', name: 'Gluten free' },
};

export const markKinds = { range: 'Range', certification: 'Certification', welfare: 'Animal welfare', origin: 'Origin', dietary: 'Dietary' };

function item(name, unit, aisle, carry, ocado, tesco) {
  const offers = (packs, retailer) => packs.map(([size, price, title = name, url, marks = []], index) => ({
    id: `${retailer}-${index}`, title, size, price, url: url ?? searchUrl(retailer, title), marks,
  }));
  return { name, unit, aisle, carry, offers: { ocado: offers(ocado, 'ocado'), tesco: offers(tesco, 'tesco') } };
}

export function searchUrl(retailer, itemName) {
  const url = new URL(retailer === 'ocado' ? 'https://www.ocado.com/search' : 'https://www.tesco.com/shop/en-GB/search');
  url.searchParams.set(retailer === 'ocado' ? 'q' : 'query', itemName);
  return url.href;
}

// Illustrative shelf packs and prices in pence. Review live pack sizes and prices with the retailer.
export const ingredients = {
  chicken: item('Chicken breast', 'g', 'Meat & fish', false, [[650, 490, 'Ocado British chicken breast', null, ['british']], [650, 900, 'M&S British chicken breast', chickenOcado, ['ms', 'british']]], [[350, 267, 'Tesco British chicken breast', null, ['british']], [650, 495, 'Tesco British chicken breast', chickenTesco, ['british']]]),
  thighs: item('Boneless chicken thighs', 'g', 'Meat & fish', false, [[600, 495], [600, 690, 'M&S British boneless chicken thighs', null, ['ms', 'british']]], [[600, 440]]),
  salmon: item('Salmon fillets', 'g', 'Meat & fish', false, [[240, 480], [500, 920], [480, 1080, 'M&S salmon fillets', null, ['ms']]], [[240, 445], [500, 860]]),
  cod: item('Cod fillets', 'g', 'Meat & fish', false, [[250, 490], [500, 945], [500, 1000, 'M&S cod fillets', null, ['ms']]], [[260, 475], [500, 900]]),
  lemon: item('Lemon', 'each', 'Fruit & veg', true, [[1, 40], [4, 130]], [[1, 35], [4, 120]]),
  broccoli: item('Broccoli', 'g', 'Fruit & veg', false, [[350, 115], [500, 165]], [[375, 95], [500, 140]]),
  peppers: item('Red pepper', 'each', 'Fruit & veg', false, [[1, 65], [3, 175]], [[1, 60], [3, 165]]),
  sweetPotato: item('Sweet potato', 'g', 'Fruit & veg', true, [[500, 115], [1000, 180]], [[500, 95], [1000, 160]]),
  babyPotato: item('Baby potatoes', 'g', 'Fruit & veg', true, [[750, 145], [1000, 185]], [[750, 130], [1000, 155]]),
  greenBeans: item('Green beans', 'g', 'Fruit & veg', false, [[220, 170]], [[220, 150]]),
  onion: item('Red onion', 'each', 'Fruit & veg', true, [[1, 35], [3, 100]], [[1, 30], [3, 85]]),
  garlic: item('Garlic bulb', 'each', 'Fruit & veg', true, [[1, 60], [3, 130]], [[1, 50], [3, 115]]),
  spinach: item('Baby spinach', 'g', 'Fruit & veg', false, [[200, 165]], [[200, 135]]),
  tomatoes: item('Cherry tomatoes', 'g', 'Fruit & veg', false, [[250, 140]], [[250, 115]]),
  carrots: item('Carrot', 'g', 'Fruit & veg', true, [[500, 75], [1000, 105]], [[500, 65], [1000, 90]]),
  yoghurt: item('Plain Greek-style yoghurt', 'g', 'Chilled', false, [[200, 120], [500, 210]], [[200, 110], [500, 180]]),
  rice: item('Dry brown rice', 'g', 'Cupboard', true, [[500, 170], [1000, 235]], [[500, 150], [1000, 210]]),
  whiteRice: item('Dry white long-grain rice', 'g', 'Cupboard', true,
    [[500, 230, 'Tilda Long Grain Rice', 'https://www.ocado.com/products/tilda-long-grain-rice/57925011'],
     [1000, 125, 'M&S Easy Cook Long Grain Rice', 'https://www.ocado.com/products/m-s-easy-cook-long-grain-rice/505077011']],
    [[1000, 125, 'Tesco Easy Cook Long Grain Rice', 'https://www.tesco.com/shop/en-GB/products/254877356']]),
  pasta: item('Wholewheat pasta', 'g', 'Cupboard', true, [[500, 140]], [[500, 95]]),
  chickpeas: item('400 g tin of chickpeas', 'each', 'Cupboard', true, [[1, 70], [4, 250]], [[1, 55], [4, 200]]),
  cannellini: item('400 g tin of cannellini beans', 'each', 'Cupboard', true, [[1, 85]], [[1, 70]]),
  lentils: item('Dried red lentils', 'g', 'Cupboard', true, [[500, 185]], [[500, 155]]),
  tinnedTomatoes: item('400 g tin of chopped tomatoes', 'each', 'Cupboard', true, [[1, 75], [4, 260]], [[1, 55], [4, 200]]),
  quinoa: item('Dry quinoa', 'g', 'Cupboard', true, [[300, 215], [500, 330]], [[300, 200], [500, 295]]),
  oil: item('Olive oil', 'ml', 'Seasoning', true, [[250, 400], [500, 650]], [[250, 370], [500, 580]]),
  paprika: item('Smoked paprika', 'g', 'Seasoning', true, [[45, 155]], [[45, 105]]),
  cumin: item('Ground cumin', 'g', 'Seasoning', true, [[40, 145]], [[40, 100]]),
  oregano: item('Dried oregano', 'g', 'Seasoning', true, [[15, 135]], [[15, 100]]),
  salt: item('Table salt', 'g', 'Seasoning', true, [[350, 95]], [[350, 75]]),
  pepper: item('Ground black pepper', 'g', 'Seasoning', true, [[25, 160]], [[25, 115]]),
  blackBeans: item('400 g tin of black beans', 'each', 'Cupboard', true, [[1, 85]], [[1, 65]]),
  butterBeans: item('400 g tin of butter beans', 'each', 'Cupboard', true, [[1, 85]], [[1, 65]]),
  greenLentils: item('400 g tin of green lentils', 'each', 'Cupboard', true, [[1, 90]], [[1, 65]]),
  pitta: item('Wholemeal pitta', 'each', 'Bakery', false, [[6, 115]], [[6, 85]]),
  leeks: item('Leeks', 'g', 'Fruit & veg', false, [[500, 195]], [[500, 165]]),
  barley: item('Dry pearl barley', 'g', 'Cupboard', true, [[500, 155]], [[500, 110]]),
  mushrooms: item('Chestnut mushrooms', 'g', 'Fruit & veg', false, [[250, 130], [400, 200]], [[250, 115], [400, 185]]),
  tofu: item('Firm tofu', 'g', 'Chilled', false, [[280, 275]], [[280, 250]]),
  edamame: item('Frozen shelled edamame', 'g', 'Frozen', true, [[500, 270]], [[500, 225]]),
  eggs: item('Medium free-range eggs', 'each', 'Chilled', false, [[6, 200], [12, 345]], [[6, 185], [12, 315]]),
  cauliflower: item('Medium cauliflower', 'each', 'Fruit & veg', false, [[1, 165]], [[1, 140]]),
  couscous: item('Dry couscous', 'g', 'Cupboard', true,
    [[500, 150, 'M&S Wholewheat Couscous', 'https://www.ocado.com/products/m-s-wholewheat-couscous/528661011']],
    [[500, 130, 'Tesco Cous Cous', 'https://www.tesco.com/shop/en-GB/products/256532598']]),
  apricots: item('Dried apricots', 'g', 'Cupboard', true, [[200, 215]], [[200, 185]]),
  cinnamon: item('Ground cinnamon', 'g', 'Seasoning', true, [[40, 155]], [[40, 110]]),
  soySauce: item('Reduced-salt soy sauce', 'ml', 'Seasoning', true, [[150, 230]], [[150, 175]]),
  ginger: item('Fresh ginger', 'g', 'Fruit & veg', true, [[100, 110]], [[100, 90]]),
  garamMasala: item('Garam masala', 'g', 'Seasoning', true, [[40, 165]], [[40, 110]]),
  cucumber: item('Cucumber', 'each', 'Fruit & veg', false, [[1, 105]], [[1, 90]]),
  ...Object.fromEntries(Object.entries(classicStock).map(([code, stock]) => [code, item(...stock)])),
};

export const examplePantry = { oil: 140, paprika: 18, cumin: 12, oregano: 10, salt: 100, pepper: 25, rice: 250 };

export const recipes = [
  {
    id: 'lemon-chicken', name: 'Lemon & paprika chicken', side: 'Broccoli, white rice and lemon yoghurt', minutes: 35, protein: 'Chicken',
    photo: 'lemon-chicken-white-rice',
    needs: { chicken: 600, lemon: 1, broccoli: 350, whiteRice: 240, yoghurt: 120, oil: 20, paprika: 5, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan and put a large roasting tray inside to heat up. Take the **chicken** out of the fridge.',
      'Rinse the **rice** in a sieve under cold water until the water runs almost clear. Cook it following the pack instructions. For the absorption method, simmer it covered in 1½ times its volume of water over the lowest heat for 12 minutes. Then take it off the heat and leave the lid on for 10 minutes.',
      'Pat the **chicken** dry with kitchen paper. If any breast is thicker than about 3 cm, slice it in half horizontally so that all the pieces cook at the same rate.',
      'Finely grate the zest from the **lemon**, then halve it. In a bowl, mix 2 teaspoons of the **oil** with the **paprika**, half the zest, most of the **salt** and all the **pepper**. Turn the **chicken** in this mixture until it is coated.',
      'Cut the **broccoli** into small florets. Peel the stalk if it is woody and slice it into thin coins. Toss the **broccoli** with the remaining **oil** and a pinch of **salt**.',
      'Lay the **chicken** on the hot tray and roast for 10 minutes. Add the **broccoli** around the **chicken** and roast for 12–14 minutes more. The broccoli is ready when its edges are charred. The chicken is ready when the thickest part reaches 75°C for 30 seconds, or when it is white all the way through and its juices run clear.',
      'While the chicken roasts, stir the remaining zest and the juice of half the lemon into the **yoghurt** with a pinch of **salt**. Cut the other half of the **lemon** into wedges.',
      'Rest the chicken on a board for 5 minutes, then slice it. Fluff the rice with a fork. Serve the rice with the chicken, broccoli, lemon yoghurt and lemon wedges.',
    ],
  },
  {
    id: 'chickpea-bowl', name: 'Crispy chickpea bowls', side: 'Roasted sweet potato, peppers and lemon yoghurt', minutes: 40, protein: 'Vegetarian',
    needs: { chickpeas: 2, sweetPotato: 500, peppers: 2, lemon: 1, rice: 200, yoghurt: 180, oil: 25, cumin: 5, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cut the sweet potato and peppers into bite-sized pieces, then drain and pat the chickpeas dry.',
      'Toss the sweet potato with half the oil and roast for 10 minutes. Add the peppers and chickpeas, the remaining oil, cumin, salt and pepper. Roast for another 20–25 minutes, turning once. Cook the rice in parallel.',
      'Whisk the yoghurt with the lemon zest and juice. Divide the rice and roasted vegetables between bowls and spoon over the dressing.',
    ],
  },
  {
    id: 'paprika-salmon', name: 'Smoky salmon traybake', side: 'Crisp baby potatoes and green beans', minutes: 40, protein: 'Fish',
    needs: { salmon: 480, babyPotato: 750, greenBeans: 400, lemon: 1, oil: 25, paprika: 4, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Halve the **potatoes**, and quarter any that are larger than a walnut, so that all the pieces are a similar size. Pat them dry with kitchen paper.',
      'Toss the **potatoes** on a large roasting tray with 4 teaspoons of the **oil**, most of the **salt** and the **pepper**. Spread them out cut side down in a single layer, using two trays if they are crowded. Roast for 22–25 minutes, until the undersides are golden.',
      'Meanwhile, pat the **salmon** dry. Finely grate the **lemon** zest and mix it with the remaining **oil**, the **paprika** and a pinch of **salt**. Rub the mixture over the flesh side of the fillets. Cut the **lemon** into wedges.',
      'Turn the **potatoes** and push them to the edges of the tray. Lay the **salmon** skin side down in the middle and add the lemon wedges. Roast for 10–14 minutes. The salmon is ready when it is opaque in the centre and flakes easily when pressed with a fork.',
      'While the salmon roasts, trim the stalk ends from the **green beans**. Steam them over simmering water, or boil them in salted water, for 4–5 minutes until tender but still bright green. Drain them well.',
      'Rest the salmon for 2 minutes. Serve it with the potatoes and beans, and squeeze the roasted lemon wedges over the top.',
    ],
  },
  {
    id: 'lentil-pasta', name: 'Tomato & red lentil ragù', side: 'Wholewheat pasta, red pepper and spinach', minutes: 40, protein: 'Vegetarian',
    needs: { lentils: 180, tinnedTomatoes: 2, pasta: 320, onion: 1, peppers: 1, spinach: 200, oil: 15, oregano: 3, salt: 3, pepper: 1 },
    steps: [
      'Finely dice the onion and pepper. Soften in the oil for 7 minutes, then add the oregano, salt and black pepper.',
      'Rinse the lentils. Add them to the pan with the tomatoes and 350 ml water. Simmer gently until the lentils are soft, 20–25 minutes, stirring occasionally. Add a splash of water if the sauce gets too thick.',
      'Cook the pasta according to its packet. Wilt the spinach into the sauce, then fold the drained pasta through it and serve.',
    ],
  },
  {
    id: 'cod-beans', name: 'Roasted cod & white beans', side: 'Tomatoes, cannellini beans and spinach', minutes: 30, protein: 'Fish',
    needs: { cod: 500, tomatoes: 500, cannellini: 3, spinach: 180, lemon: 1, oil: 20, oregano: 3, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Heat most of the oil in an ovenproof pan, add the tomatoes, oregano and salt and cook for 5 minutes.',
      'Stir in the drained beans, spinach and 100 ml water. Lay the cod on top, drizzle with the remaining oil and season with pepper.',
      'Roast until the cod flakes and is cooked through, about 12–16 minutes. Finish with lemon juice and divide the fish and beans between four bowls.',
    ],
  },
  {
    id: 'chicken-quinoa', name: 'Paprika chicken & quinoa', side: 'Roast carrots, red peppers and herbed yoghurt', minutes: 40, protein: 'Chicken',
    needs: { thighs: 600, carrots: 500, peppers: 2, quinoa: 240, yoghurt: 120, lemon: 1, oil: 20, paprika: 5, oregano: 2, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cut the carrots and peppers into rough chunks. Toss with half the oil, salt and pepper and spread over a large tray.',
      'Coat the chicken with the rest of the oil and the paprika. Roast on the tray for 24–30 minutes, until the thickest part of the chicken reaches 75°C for 30 seconds and the vegetables are tender. Cook the quinoa according to the packet.',
      'Whisk the yoghurt with lemon juice and oregano. Serve with the quinoa, sliced chicken and roasted vegetables.',
    ],
  },
  {
    id: 'broccoli-pasta', name: 'Lemony chickpea pasta', side: 'Roast broccoli and a quick yoghurt sauce', minutes: 30, protein: 'Vegetarian',
    needs: { chickpeas: 2, broccoli: 500, pasta: 320, yoghurt: 180, lemon: 1, oil: 20, cumin: 3, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Drain the chickpeas and chop the broccoli into florets. Toss with the oil, cumin, salt and pepper and roast for 18–22 minutes.',
      'Cook the pasta, reserving a mug of its cooking water. Whisk the yoghurt with lemon zest and juice and a little warm cooking water.',
      'Off the heat, mix the pasta with the yoghurt dressing. Loosen with more cooking water as needed and top with the roasted chickpeas and broccoli.',
    ],
  },
  {
    id: 'salmon-rice', name: 'Salmon & sweet potato bowls', side: 'Brown rice, broccoli and lemon yoghurt', minutes: 40, protein: 'Fish',
    needs: { salmon: 480, sweetPotato: 500, rice: 240, broccoli: 350, yoghurt: 120, lemon: 1, oil: 20, paprika: 4, salt: 3, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cook the rice according to the packet and cut the sweet potato into small chunks.',
      'Toss the potato with half the oil, salt and pepper and roast for 15 minutes. Add the broccoli and the salmon, coated in the remaining oil and paprika. Roast until the salmon is cooked through and flakes readily, about 12–15 minutes.',
      'Mix the yoghurt with lemon zest and juice. Serve the fish and vegetables over the rice and spoon the dressing over each bowl.',
    ],
  },
  {
    id: 'black-bean-chilli', name: 'Smoky black bean chilli', side: 'Sweet potato, brown rice and plain yoghurt', minutes: 40, protein: 'Vegetarian',
    fibre: 'Black beans, brown rice and skin-on sweet potato.',
    inspiration: { name: 'Mindful Chef’s black bean chilli', url: 'https://www.mindfulchef.com/healthy-recipes/speedy-black-bean-chilli' },
    needs: { blackBeans: 3, sweetPotato: 500, rice: 180, peppers: 1, onion: 1, tinnedTomatoes: 2, yoghurt: 120, oil: 20, cumin: 4, paprika: 4, salt: 2, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Scrub the sweet potatoes and cut them into 2 cm cubes. Toss with half the oil and roast for 25 minutes. Cook the rice according to the packet.',
      'Dice the onion and pepper. Soften them in the remaining oil in a large saucepan for 7 minutes. Stir in the cumin and paprika briefly, then add the chopped tomatoes and the drained, rinsed beans.',
      'Simmer the chilli for 15 minutes, adding a splash of water if needed. Stir in the roasted sweet potato, season with salt and pepper, and serve over rice with a spoonful of yoghurt.',
    ],
  },
  {
    id: 'butter-bean-stew', name: 'Butter bean & spinach stew', side: 'Tomato, carrots and toasted wholemeal pitta', minutes: 35, protein: 'Plant-based',
    fibre: 'Butter beans, carrots, spinach and wholemeal pitta.',
    inspiration: { name: 'Mindful Chef’s butter bean bowls', url: 'https://www.mindfulchef.com/healthy-recipes/sweet-potato-and-butter-beans-with-live-raita' },
    needs: { butterBeans: 3, spinach: 200, carrots: 250, onion: 1, tinnedTomatoes: 2, pitta: 4, lemon: 1, oil: 20, oregano: 3, paprika: 3, salt: 2, pepper: 1 },
    steps: [
      'Finely chop the onion and quarter the carrots lengthways, then slice thinly. Cook in the oil over medium heat for 8 minutes, stirring occasionally.',
      'Stir in the oregano and paprika, then add the tomatoes and 150 ml water. Simmer for 12 minutes. Drain and rinse the butter beans, stir them in and cook for another 5 minutes.',
      'Fold in the spinach until it wilts. Finish with lemon juice, salt and pepper. Toast the pittas and serve with the stew.',
    ],
  },
  {
    id: 'chicken-leek-barley', name: 'Chicken, leek & pearl barley', side: 'One-pan dinner with carrots and lemon', minutes: 55, protein: 'Chicken',
    fibre: 'Pearl barley, carrots and leeks.',
    needs: { thighs: 600, leeks: 300, carrots: 250, barley: 260, lemon: 1, oil: 20, oregano: 3, paprika: 4, salt: 2, pepper: 1 },
    steps: [
      'Halve and wash the leeks, then slice them. Dice the carrots and rinse the pearl barley. Season the chicken with the paprika, salt and pepper.',
      'Heat the oil in a large, deep frying pan. Brown the thighs for 3–4 minutes a side and set them aside on a plate. In the same pan, soften the leeks and carrots for 5 minutes.',
      'Stir in the barley, oregano and 850 ml water. Simmer covered for 15 minutes. Return the chicken and its juices to the pan and simmer for another 20–25 minutes. Add a splash of water if needed. The barley should be tender and the thickest part of the chicken should reach 75°C for 30 seconds.',
      'Stir lemon zest and juice into the barley just before serving it with the chicken.',
    ],
  },
  {
    id: 'salmon-green-lentils', name: 'Lemon salmon & green lentils', side: 'Baby potatoes and broccoli', minutes: 40, protein: 'Fish',
    fibre: 'Green lentils, broccoli and skin-on baby potatoes.',
    inspiration: { name: 'Mindful Chef’s warm salmon and lentil salad', url: 'https://www.mindfulchef.com/healthy-recipes/smoked-salmon-quinoa-and-lentil-risotto' },
    needs: { salmon: 480, greenLentils: 2, babyPotato: 600, broccoli: 350, lemon: 1, oil: 25, oregano: 3, salt: 2, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Halve the potatoes and toss with most of the oil and some of the salt. Roast cut-side down for 22 minutes.',
      'Break the broccoli into florets. Add it and the salmon to the tray, rub with the remaining oil and season with pepper and lemon zest. Roast for a further 10–14 minutes, until the salmon is cooked through and flakes readily.',
      'Drain and rinse the lentils. Warm them in a small pan with the oregano and a splash of water, then stir in the lemon juice and remaining salt. Serve alongside the salmon, potatoes and broccoli.',
    ],
  },
  {
    id: 'mushroom-lentil-pasta', name: 'Mushroom & green lentil pasta', side: 'Wholewheat pasta with a tomato and carrot ragù', minutes: 35, protein: 'Plant-based',
    fibre: 'Green lentils, wholewheat pasta, mushrooms and carrots.',
    inspiration: { name: 'NHS veggie spag bol', url: 'https://www.nhs.uk/healthier-families/recipes/veggie-spag-bol-recipe/' },
    needs: { pasta: 320, mushrooms: 400, greenLentils: 2, carrots: 200, onion: 1, tinnedTomatoes: 2, oil: 20, oregano: 4, salt: 2, pepper: 1 },
    steps: [
      'Dice the onion, grate the carrots and finely chop the mushrooms. Soften the onion and carrots in the oil for 5 minutes. Add the mushrooms and cook over medium-high heat for 7–8 minutes, until they start to brown.',
      'Add the oregano and tomatoes. Drain and rinse the lentils, stir them into the sauce and simmer uncovered for 15 minutes. Season with salt and pepper.',
      'Cook the wholewheat pasta according to the packet, saving a mugful of its water. Toss the pasta with the ragù and add a splash of that water if the sauce is too thick.',
    ],
  },
  {
    id: 'tofu-edamame-bowls', name: 'Crispy tofu & edamame bowls', side: 'Brown rice, roasted greens and lemon yoghurt', minutes: 40, protein: 'Vegetarian',
    fibre: 'Shelled edamame, broccoli, carrots and brown rice.',
    needs: { tofu: 560, edamame: 320, rice: 220, broccoli: 350, carrots: 250, lemon: 1, yoghurt: 150, oil: 25, paprika: 4, cumin: 2, salt: 2, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cook the rice according to the packet. Pat the tofu dry and cut it into 2 cm cubes.',
      'Cut the carrots into thin batons and separate the broccoli into florets. Toss the tofu and carrots with most of the oil, the paprika, cumin, salt and pepper. Roast on a large tray for 12 minutes, then add the broccoli with the rest of the oil. Roast for another 12–15 minutes, until the tofu is golden.',
      'Cook the edamame according to the packet. Mix the yoghurt with lemon zest and juice. Divide the rice, tofu and vegetables between four bowls and spoon over the dressing.',
    ],
  },
  {
    id: 'white-bean-shakshuka', name: 'White bean shakshuka', side: 'Eggs, spinach and crisp wholemeal pitta', minutes: 40, protein: 'Vegetarian',
    originRegion: 'North African adaptation',
    fibre: 'Cannellini beans, peppers, spinach and wholemeal pitta.',
    inspiration: { name: 'NHS egg shakshuka', url: 'https://www.nhs.uk/healthier-families/recipes/shakshuka/' },
    needs: { eggs: 8, cannellini: 2, tinnedTomatoes: 2, peppers: 2, spinach: 160, onion: 1, pitta: 4, oil: 20, paprika: 4, cumin: 3, salt: 2, pepper: 1 },
    steps: [
      'Dice the onion and peppers. Cook them in the oil in a wide, lidded frying pan for 8 minutes. Stir in the paprika and cumin for 30 seconds.',
      'Add the tomatoes and the drained, rinsed beans. Simmer uncovered for 12–15 minutes, until the sauce thickens enough to hold a shallow well. Stir in the spinach, salt and pepper.',
      'Make eight small wells and crack an egg into each. Cover the pan and cook gently for 8–12 minutes, until the whites and yolks are set. Serve with the toasted pittas.',
    ],
  },
  {
    id: 'cauliflower-chickpea-quinoa', name: 'Roast cauliflower & chickpeas', side: 'Quinoa, roasted carrots and lemon yoghurt', minutes: 40, protein: 'Vegetarian',
    fibre: 'Chickpeas, cauliflower, carrots and quinoa.',
    needs: { cauliflower: 1, chickpeas: 2, quinoa: 240, carrots: 300, lemon: 1, yoghurt: 150, oil: 25, paprika: 4, cumin: 4, salt: 2, pepper: 1 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cut the cauliflower into florets and the carrots into slim batons. Toss with most of the oil, the cumin, paprika, salt and pepper. Roast on a large tray for 12 minutes.',
      'Drain and rinse the chickpeas, then pat them dry. Toss them with the remaining oil and add to the tray. Roast for another 15–18 minutes, until the cauliflower is tender and the chickpeas have started to crisp. Cook the quinoa according to the packet.',
      'Stir lemon zest and juice into the yoghurt. Spoon the quinoa into bowls, add the roasted vegetables and chickpeas, then drizzle over the yoghurt.',
    ],
  },
  {
    id: 'chickpea-apricot-tagine', name: 'Chickpea & apricot tagine', side: 'Carrots, spinach and couscous', minutes: 40, protein: 'Plant-based', cuisine: 'Moroccan-inspired', country: 'MA',
    fibre: 'Chickpeas, carrots, spinach and dried apricots.',
    inspiration: { name: 'Moroccan Cooks’ vegetable tagine', url: 'https://moroccancooks.com/recipes/moroccan-vegetable-tagine' },
    needs: { chickpeas: 3, couscous: 240, carrots: 300, spinach: 100, apricots: 75, tinnedTomatoes: 2, onion: 1, lemon: 1, oil: 20, cumin: 4, paprika: 3, cinnamon: 2, salt: 2, pepper: 1 },
    steps: [
      'Dice the onion, slice the carrots and roughly chop the apricots. Warm the oil in a deep saucepan and cook the onion and carrots for 8 minutes. Stir in the cumin, paprika and cinnamon for 30 seconds.',
      'Add the tomatoes, apricots, drained and rinsed chickpeas, and 150 ml water. Cover and simmer for 18–22 minutes until the carrots are tender, then fold in the spinach until wilted.',
      'Prepare the couscous according to the packet. Fluff it with a fork, then season the tagine with lemon juice, salt and pepper and serve it over the couscous.',
    ],
  },
  {
    id: 'soy-ginger-salmon', name: 'Soy & ginger salmon rice bowls', side: 'White rice, edamame and broccoli', minutes: 30, protein: 'Fish', cuisine: 'Japanese-inspired', country: 'JP',
    fibre: 'Edamame and broccoli.',
    inspiration: { name: 'Just One Cookbook’s teriyaki salmon', url: 'https://www.justonecookbook.com/teriyaki-salmon-recipe/' },
    needs: { salmon: 480, whiteRice: 240, edamame: 320, broccoli: 350, soySauce: 35, ginger: 15, lemon: 1, oil: 20 },
    steps: [
      'Heat the oven to 220°C / 200°C fan. Cook the rice according to the packet. Peel and grate the ginger and mix it with the soy sauce, half the oil and a squeeze of lemon juice.',
      'Cut the broccoli into florets and toss with the remaining oil. Put the salmon beside it on a lined tray and spoon the soy and ginger mixture over the fish. Roast for 12–16 minutes, until the broccoli is tender and the salmon is cooked through and flakes readily.',
      'Cook the edamame according to the packet. Spoon the rice into four bowls and add the salmon, broccoli and edamame. Finish with wedges of the remaining lemon.',
    ],
  },
  {
    id: 'spinach-chana-masala', name: 'Chana masala with spinach', side: 'Tomato chickpea curry and white rice', minutes: 35, protein: 'Plant-based', cuisine: 'Indian-inspired', country: 'IN',
    fibre: 'Chickpeas, spinach and tomatoes.',
    inspiration: { name: 'Swasthi Shreekanth’s chana masala', url: 'https://www.indianhealthyrecipes.com/chana-masala/' },
    needs: { chickpeas: 3, whiteRice: 220, tinnedTomatoes: 2, spinach: 150, onion: 1, garlic: 1, ginger: 15, garamMasala: 6, cumin: 4, lemon: 1, oil: 20, salt: 2, pepper: 1 },
    steps: [
      'Cook the rice according to the packet. Finely chop the onion and two cloves from the garlic bulb, and peel and grate the ginger. Cook the onion in the oil over medium heat for 8 minutes, then add the garlic, ginger, cumin and half the garam masala for 1 minute.',
      'Add the tomatoes, drained and rinsed chickpeas, and 120 ml water. Simmer uncovered for 15–18 minutes. Lightly crush a few chickpeas against the pan to thicken the sauce.',
      'Fold in the spinach, remaining garam masala, salt and pepper. Cook for 2 minutes until the spinach wilts, then finish with lemon juice and serve with rice.',
    ],
  },
  {
    id: 'chicken-souvlaki-pitta', name: 'Chicken souvlaki pittas', side: 'Cucumber, lentil and tomato salad with lemon yoghurt', minutes: 35, protein: 'Chicken', cuisine: 'Greek-inspired', country: 'GR',
    fibre: 'Green lentils, wholemeal pitta, cucumber and tomatoes.',
    inspiration: { name: 'Akis Petretzikis’s chicken souvlaki', url: 'https://akispetretzikis.com/en/recipe/greek-chicken-souvlaki' },
    needs: { chicken: 600, pitta: 4, cucumber: 1, tomatoes: 250, greenLentils: 1, yoghurt: 180, lemon: 1, onion: 1, oregano: 5, oil: 25, salt: 2, pepper: 1 },
    prepNote: 'Marinate the chicken for at least 15 minutes. You can do it up to 4 hours ahead and keep it covered in the fridge.',
    steps: [
      'Finely grate the **lemon** zest into one small bowl and squeeze the juice into another. You should have about 3 tablespoons of juice.',
      'Pat the **chicken** dry and cut it into 2–3 cm pieces. In a bowl, toss it with 1 tablespoon of the **oil**, the **oregano**, half the zest, 1 tablespoon of the lemon juice, half the **salt** and the **pepper**. Leave it to marinate for 15 minutes while you make the salad. If you are using wooden skewers, soak them in water for this time.',
      'Finely chop the **red onion** and soak it in cold water for 5 minutes to soften its bite, then drain it. Halve the **cucumber** lengthways, scoop out the seeds if they are watery, and dice it. Halve the **tomatoes**. Drain and rinse the **lentils**.',
      'Toss the **onion**, **cucumber**, **tomatoes** and **lentils** with the remaining **oil**, 1 tablespoon of the lemon juice and a pinch of **salt**. Stir the rest of the zest and lemon juice into the **yoghurt** with a pinch of **salt**.',
      'If you are using skewers, thread the **chicken** onto them without packing the pieces tightly. Heat a griddle or large frying pan over medium-high heat for 3 minutes, until very hot.',
      'Cook the **chicken** in a single layer, in two batches if needed. Leave it untouched for 3 minutes until it is browned underneath, then turn it every couple of minutes for another 7–10 minutes. It is ready when the thickest piece reaches 75°C for 30 seconds, or when it is white all the way through with no pink.',
      'Warm the **pittas** in a toaster or a dry pan for 30–60 seconds each side until they puff up, then split them open. Fill them with the chicken, some salad and a spoonful of lemon yoghurt. Serve the remaining salad and yoghurt on the side.',
    ],
  },
  ...classicRecipes,
];

// Replace the bundled catalogue with one served by the planner's database, keeping the same exported objects.
// A catalogue that does not cover every recipe ingredient for both retailers is ignored.
export function useCatalogue(next) {
  const complete = Array.isArray(next?.recipes) && next.recipes.length >= 4 && next.ingredients
    && next.recipes.every(recipe => recipe.steps?.length && Object.keys(recipe.needs ?? {}).length
      && Object.keys(recipe.needs).every(code => ['ocado', 'tesco'].every(shop => next.ingredients[code]?.offers?.[shop]?.length)));
  if (!complete) return false;
  for (const code of Object.keys(ingredients)) delete ingredients[code];
  Object.assign(ingredients, next.ingredients);
  if (next.qualityMarks && typeof next.qualityMarks === 'object') {
    for (const code of Object.keys(qualityMarks)) delete qualityMarks[code];
    Object.assign(qualityMarks, next.qualityMarks);
  }
  recipes.splice(0, recipes.length, ...next.recipes);
  return true;
}
