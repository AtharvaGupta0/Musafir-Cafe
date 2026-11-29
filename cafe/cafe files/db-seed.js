/**
 * Musafir Café - Database Seed Script
 * Run once: node db-seed.js
 * Populates categories and 60+ menu items extracted from all menu pages.
 * Safe to re-run — clears and re-seeds on each run.
 */

const { db } = require('./db');

console.log('🌱  Seeding Musafir Café database...');

// ─── Wipe existing data ───────────────────────────────────────────────────────
db.exec('DELETE FROM menu_items');
db.exec('DELETE FROM categories');
db.exec("DELETE FROM sqlite_sequence WHERE name IN ('categories','menu_items')");

// ─── Insert helpers ───────────────────────────────────────────────────────────
const insertCategory = db.prepare(`
  INSERT INTO categories (slug, name, icon, page, sort_order)
  VALUES (@slug, @name, @icon, @page, @sort_order)
`);

const insertItem = db.prepare(`
  INSERT INTO menu_items
    (category_id, name, description, price, badge, tags, image_url, is_available, is_featured, sort_order)
  VALUES
    (@category_id, @name, @description, @price, @badge, @tags, @image_url, @is_available, @is_featured, @sort_order)
`);

// ─── CATEGORIES ───────────────────────────────────────────────────────────────
const categories = [
  { slug:'coffee',    name:'Coffee & Drinks',     icon:'coffee',           page:'menu-coffee.html',   sort_order:1 },
  { slug:'teas',      name:'Teas & Infusions',    icon:'emoji_food_beverage', page:'menu-teas.html', sort_order:2 },
  { slug:'veg-bites', name:'Veg Bites & Tapas',   icon:'tapas',            page:'menu-veg-bites.html',sort_order:3 },
  { slug:'veg-mains', name:'Veg Mains & Pasta',   icon:'dinner_dining',    page:'menu-veg-main.html', sort_order:4 },
  { slug:'non-veg',   name:'Non-Veg Specialties', icon:'kebab_dining',     page:'menu-non-veg.html',  sort_order:5 },
  { slug:'bar',       name:'Bar & Cellar',         icon:'local_bar',        page:'menu-bar.html',      sort_order:6 },
  { slug:'desserts',  name:'Desserts & Sweets',   icon:'cake',             page:'menu-dessert.html',  sort_order:7 },
  { slug:'bakery',    name:'Bakery & Pastries',   icon:'bakery_dining',    page:'menu-bakery.html',   sort_order:8 },
];

const catMap = {};
for (const c of categories) {
  const info = insertCategory.run(c);
  catMap[c.slug] = info.lastInsertRowid;
}

// ─── MENU ITEMS ───────────────────────────────────────────────────────────────

const seedItems = db.transaction((items) => {
  for (const item of items) {
    insertItem.run(item);
  }
});

// COFFEE & DRINKS (menu-coffee.html)
const coffeeItems = [
  { name:'Atelier Signature Cortado',        description:'Double ristretto, textured oat milk, Madagascar vanilla dust.',                                    price:295,  badge:'House Hero',      tags:'coffee,espresso,oat-milk',           is_featured:1, sort_order:1  },
  { name:'Smoked Brown Butter Flat White',   description:'House brown butter reduction, single-origin Ethiopian beans.',                                     price:365,  badge:'Micro Batch',     tags:'coffee,espresso,flat-white',         is_featured:1, sort_order:2  },
  { name:'Salted Caramel Macadamia Latte',   description:'Cold foam, crushed toasted macadamia, Hawaiian sea salt.',                                         price:395,  badge:'Cold Foam',       tags:'coffee,iced,latte',                  is_featured:0, sort_order:3  },
  { name:'Spanish Honey & Cinnamon Latte',   description:'Wildflower honey, Ceylon cinnamon, velvety whole milk.',                                           price:385,  badge:'Raw Botanicals',  tags:'coffee,espresso,botanical',          is_featured:0, sort_order:4  },
  { name:'Cardamom Rose Velvet Latte',       description:'Crushed green cardamom, Damascus rose water essence, silky steamed oat milk.',                     price:425,  badge:'Botanical Steam', tags:'coffee,espresso,botanical,plant-based',is_featured:1,sort_order:5  },
  { name:'Single-Origin Guji Aeropress',     description:'Candied bergamot, sweet red currants, clean full-bodied Aeropress extraction.',                    price:345,  badge:'Inverted Press',  tags:'coffee,pourover,filter',             is_featured:0, sort_order:6  },
  { name:'Smoked Maple Bourbon Barrel Latte',description:'Double espresso, Vermont maple syrup aged in charred oak barrels, steamed oat milk, smoked sea salt.',price:425, badge:'Bourbon Cask',  tags:'coffee,espresso,specialty',          is_featured:0, sort_order:7  },
  { name:'Spiced Hazelnut Espresso Macchiato',description:'Ristretto double pull, house-roasted hazelnut paste, velvety dollop of microfoam.',               price:325,  badge:'Double Pull',     tags:'coffee,espresso,macchiato',          is_featured:0, sort_order:8  },
  { name:'Ethiopia Yirgacheffe Jasmine',     description:'Notes of bergamot, peach nectar, jasmine bloom. Chemex / V60.',                                    price:425,  badge:'Washed Process',  tags:'coffee,pourover,filter,single-origin',is_featured:1,sort_order:9  },
  { name:'Colombia Geisha Huila',            description:'Rare varietal, candied citrus, tropical papaya, silky body.',                                      price:495,  badge:'Reserve Tier',    tags:'coffee,pourover,geisha,single-origin', is_featured:1,sort_order:10 },
  { name:'Kyoto Slow Drip Cold Brew',        description:'18-hour Dutch drip over ice sphere, dark chocolate finish.',                                       price:395,  badge:'18-Hour Extract', tags:'coffee,cold-brew,iced',              is_featured:1, sort_order:11 },
  { name:'Panama Boquete Geisha Natural',    description:'Jasmine blossoms, peach nectar, delicate star anise, candied tangerine peel. Kalita Wave 185.',     price:575,  badge:'Grand Cru',       tags:'coffee,pourover,geisha,single-origin',is_featured:0,sort_order:12 },
  { name:'Oat Milk Cascara Tonic',           description:'Sun-dried cascara shell, house tonic water, oat milk foam, dried orange peel.',                    price:325,  badge:'Cold Craft',      tags:'coffee,iced,plant-based,botanical',  is_featured:0, sort_order:13 },
  { name:'Uji Matcha Ceremonial Latte',      description:'Ceremonial grade Uji matcha from Kyoto, steamed oat milk, light honey.',                           price:365,  badge:'Ceremonial Grade', tags:'coffee,matcha,plant-based',          is_featured:0, sort_order:14 },
  { name:'Classic Espresso',                 description:'Double shot, 9-bar extracted, single-origin blend.',                                               price:195,  badge:'',                tags:'coffee,espresso',                    is_featured:0, sort_order:15 },
  { name:'Cappuccino',                       description:'Silky microfoam, double espresso, house whole milk.',                                               price:245,  badge:'',                tags:'coffee,espresso,cappuccino',         is_featured:0, sort_order:16 },
  { name:'Cold Brew Concentrate',            description:'24-hour cold steep, served over black ice, full-bodied and smooth.',                                price:275,  badge:'',                tags:'coffee,cold-brew,iced',              is_featured:0, sort_order:17 },
];
seedItems(coffeeItems.map((item, i) => ({ ...item, category_id: catMap['coffee'], image_url:'', is_available:1 })));

// TEAS & INFUSIONS (menu-teas.html)
const teasItems = [
  { name:'Himalayan White Silver Needle',    description:'Hand-picked buds from Darjeeling, delicate honey-floral notes, brewed at 75°C.',                   price:325,  badge:'Estate Reserve',  tags:'tea,white-tea,himalayan',            is_featured:1, sort_order:1  },
  { name:'Wild Mountain Kawakawa Chai',      description:'Foothills herbs, wild ginger, black pepper, cinnamon, whole spices simmered 15 min.',               price:275,  badge:'Wild Foraged',    tags:'tea,chai,spiced',                    is_featured:1, sort_order:2  },
  { name:'Osmanthus Oolong Cold Brew',       description:'High mountain oolong, osmanthus flowers, cold-steeped 12 hours over ice.',                          price:295,  badge:'Cold Steep',      tags:'tea,oolong,iced,cold-brew',          is_featured:0, sort_order:3  },
  { name:'Ceremonial Gyokuro',              description:'Japanese shade-grown gyokuro, umami-forward, creamy texture.',                                       price:395,  badge:'Shade-Grown',     tags:'tea,green-tea,japanese',             is_featured:0, sort_order:4  },
  { name:'Rose Hibiscus Garden Infusion',    description:'Dried Damascus rose petals, Sudanese hibiscus, lemongrass, served warm or iced.',                   price:245,  badge:'Floral Blend',    tags:'tea,herbal,floral,caffeine-free',    is_featured:0, sort_order:5  },
  { name:'Darjeeling First Flush',           description:'2nd-flush Darjeeling estate, muscatel notes, golden liquor.',                                       price:285,  badge:'First Flush',     tags:'tea,black-tea,darjeeling',           is_featured:0, sort_order:6  },
  { name:'Lavender Earl Grey Latte',         description:'Earl Grey cold concentrate, house oat milk, dried lavender foam.',                                   price:315,  badge:'Latte Style',     tags:'tea,black-tea,latte,lavender',       is_featured:1, sort_order:7  },
  { name:'Moringa Lemongrass Cooler',        description:'Moringa powder, fresh lemongrass, house coconut water, mint.',                                      price:265,  badge:'Wellness',        tags:'tea,herbal,wellness,caffeine-free',  is_featured:0, sort_order:8  },
];
seedItems(teasItems.map(item => ({ ...item, category_id: catMap['teas'], image_url:'', is_available:1 })));

// VEG BITES & TAPAS (menu-veg-bites.html)
const vegBitesItems = [
  { name:'Whipped Fig Ricotta Crostini',     description:'Sheep ricotta, charred heirloom figs, crushed pistachios, wildflower thyme honey on wood-fired sourdough.', price:345, badge:'Bestseller', tags:'veg,crostini,starter', is_featured:1, sort_order:1 },
  { name:'Truffle Wild Rice Arancini',       description:'Carnaroli rice, porcini truffle paste, Pecorino core, saffron aioli.',                              price:395,  badge:'Truffle',         tags:'veg,arancini,fried',                 is_featured:1, sort_order:2  },
  { name:'Heirloom Burrata & Peach',         description:'Creamy burrata, roasted white peach, basil oil, smoked Maldon sea salt.',                           price:425,  badge:'Summer Edition',  tags:'veg,burrata,salad',                  is_featured:1, sort_order:3  },
  { name:'Charred Broccolini & Tahini',      description:'Wood-roasted broccolini, house sesame tahini, chilli crisp, toasted almonds.',                      price:295,  badge:'',                tags:'veg,gluten-free,vegetable',          is_featured:0, sort_order:4  },
  { name:'Smoked Honey Manchego Crostini',   description:'Aged Manchego, house-smoked wildflower honey, candied walnuts, fresh thyme.',                       price:365,  badge:'Cheese Board',    tags:'veg,crostini,cheese',                is_featured:0, sort_order:5  },
  { name:'Cast-Iron Marinated Olives',       description:'Mixed Italian and Kalamata olives, orange zest, rosemary, coriander seed, house EVOO.',             price:225,  badge:'',                tags:'veg,gluten-free,olives,snack',       is_featured:0, sort_order:6  },
  { name:'Wild Mushroom Bruschetta',         description:'Pan-roasted chanterelles, porcini and shiitake, whipped ricotta base, wood-fired country bread.',    price:385,  badge:'Foraged',         tags:'veg,mushroom,bruschetta',            is_featured:0, sort_order:7  },
  { name:'Heirloom Tomato & Stracciatella',  description:'Heirloom tomatoes, stracciatella, house pesto, aged balsamic glaze.',                               price:355,  badge:'Garden Fresh',    tags:'veg,tomato,cheese,salad',            is_featured:0, sort_order:8  },
  { name:'Roasted Beet & Goat Cheese Salad', description:'Candy-stripe beets, whipped chevre, candied pecans, blood orange vinaigrette.',                     price:335,  badge:'',                tags:'veg,salad,gluten-free,beets',        is_featured:0, sort_order:9  },
  { name:'Crispy Paneer Tikka Skewers',      description:'Marinated paneer, wood-fired, smoky yoghurt dip, chaat masala.',                                    price:325,  badge:'Desi Special',    tags:'veg,paneer,indian,skewers',          is_featured:1, sort_order:10 },
];
seedItems(vegBitesItems.map(item => ({ ...item, category_id: catMap['veg-bites'], image_url:'', is_available:1 })));

// VEG MAINS & PASTA (menu-veg-main.html)
const vegMainsItems = [
  { name:'Forest Chanterelle Pappardelle',   description:'Hand-rolled pasta, foraged chanterelle & porcini, brown butter sage, shaved truffle, Pecorino.',   price:545,  badge:'Chef Signature',  tags:'veg,pasta,truffle,featured',         is_featured:1, sort_order:1  },
  { name:'Saffron Milanese Risotto',         description:'Carnaroli rice, Acquerello 24-month aged Parmigiano-Reggiano, saffron reduction.',                  price:525,  badge:'Classic',         tags:'veg,risotto,saffron',                is_featured:1, sort_order:2  },
  { name:'Wood-Fired Romesco Flatbread',     description:'Hand-stretched flatbread, smoked romesco, roasted peppers, manchego, fresh basil.',                 price:445,  badge:'Wood-Fired',      tags:'veg,flatbread,pizza',                is_featured:0, sort_order:3  },
  { name:'Roasted Butternut Squash Galette', description:'Flaky galette, slow-roasted squash, herbed ricotta, sage brown butter, pumpkin seeds.',             price:465,  badge:'Seasonal',        tags:'veg,galette,squash',                 is_featured:0, sort_order:4  },
  { name:'Spinach & Ricotta Gnudi',          description:'Pillowy gnudi, house ricotta, wilted spinach, lemon butter, crispy sage.',                          price:495,  badge:'',                tags:'veg,gnudi,pasta',                    is_featured:0, sort_order:5  },
  { name:'Roasted Cauliflower Steak',        description:'Spiced whole roasted cauliflower, chermoula, pomegranate, hazelnut dukkah.',                        price:425,  badge:'Vegan',           tags:'veg,vegan,gluten-free,cauliflower',  is_featured:0, sort_order:6  },
  { name:'Dal Makhani Sharing Bowl',         description:'Slow-simmered black lentils 24hr, house ghee, fresh cream, buttered naan.',                        price:395,  badge:'Desi Classic',    tags:'veg,indian,lentils,dal',             is_featured:1, sort_order:7  },
  { name:'Palak Paneer & Basmati',           description:'Fresh-ground spinach gravy, house paneer, aromatic basmati rice, pickled onion.',                   price:375,  badge:'',                tags:'veg,indian,paneer,curry',            is_featured:0, sort_order:8  },
  { name:'Shakshuka with Feta',              description:'Poached eggs in spiced roasted tomato, harissa, house-made labneh, pita.',                          price:365,  badge:'Brunch Fave',     tags:'veg,eggs,shakshuka,brunch',          is_featured:0, sort_order:9  },
  { name:'Mezze Platter (Veg)',              description:'Hummus, baba ganoush, tabbouleh, stuffed vine leaves, warm pita.',                                  price:445,  badge:'Sharing',         tags:'veg,mezze,middle-eastern,sharing',   is_featured:0, sort_order:10 },
  { name:'Avocado & Heirloom Toast',         description:'Sourdough, smashed avocado, heirloom cherry tomatoes, everything bagel spice.',                     price:325,  badge:'Brunch',          tags:'veg,avocado,toast,brunch',           is_featured:0, sort_order:11 },
];
seedItems(vegMainsItems.map(item => ({ ...item, category_id: catMap['veg-mains'], image_url:'', is_available:1 })));

// NON-VEG HEARTH (menu-non-veg.html)
const nonVegItems = [
  { name:'48-Hr Braised Wagyu Short Rib',    description:'Slow braised wagyu, parsnip puree, blackberry reduction, charred shallots.',                        price:1195, badge:'Signature',       tags:'non-veg,beef,wagyu,hearth',          is_featured:1, sort_order:1  },
  { name:'Pan-Roasted Cedar Salmon',         description:'Wild Pacific king salmon, cedar plank, dill crème fraîche, pickled fennel.',                        price:895,  badge:'Wild-Caught',     tags:'non-veg,fish,salmon,seafood',        is_featured:1, sort_order:2  },
  { name:'Crispy Skin Duck Breast',          description:'Dry-aged duck breast, cherry gastrique, pommes sarladaises, micro greens.',                         price:945,  badge:'Heritage Bird',   tags:'non-veg,duck,poultry,hearth',        is_featured:1, sort_order:3  },
  { name:'Herb-Crusted Spatchcock Chicken',  description:'Free-range chicken, herbes de Provence, lemon roasted garlic jus.',                                 price:745,  badge:'Rotisserie',      tags:'non-veg,chicken,poultry,rotisserie', is_featured:0, sort_order:4  },
  { name:'Tiger Prawn & Saffron Linguine',   description:'Tiger prawns, saffron bisque, house linguine, bottarga, chilli.',                                   price:845,  badge:'Seafood Special',  tags:'non-veg,seafood,pasta,prawns',       is_featured:1, sort_order:5  },
  { name:'Lamb Rump with Chimichurri',       description:'New Zealand grass-fed lamb rump, herb chimichurri, whipped feta, roasted peppers.',                 price:995,  badge:'Pasture-Raised',  tags:'non-veg,lamb,hearth',                is_featured:0, sort_order:6  },
  { name:'Chicken Tikka Masala',             description:'Tandoor-roasted chicken, tomato-cream masala, house-ground spices, basmati rice.',                  price:425,  badge:'Desi Classic',    tags:'non-veg,chicken,indian,curry',       is_featured:1, sort_order:7  },
  { name:'Butter Chicken & Naan',            description:'Slow-cooked chicken in house butter sauce, fresh cream, hand-rolled naan.',                         price:395,  badge:'',                tags:'non-veg,chicken,indian,curry',       is_featured:0, sort_order:8  },
  { name:'Lamb Seekh Kebab',                 description:'Minced lamb with garam masala, grilled over live charcoal, mint chutney.',                          price:445,  badge:'Live Charcoal',   tags:'non-veg,lamb,kebab,indian',          is_featured:0, sort_order:9  },
  { name:'Prawn Moilee',                     description:'Coconut milk prawn curry, Malabar spices, appam.',                                                   price:525,  badge:'Coastal',         tags:'non-veg,seafood,curry,coconut',      is_featured:0, sort_order:10 },
  { name:'Eggs Benedict & House Hollandaise',description:'Free-range poached eggs, smoked ham, house hollandaise, toasted sourdough.',                        price:365,  badge:'Brunch',          tags:'non-veg,eggs,brunch',                is_featured:0, sort_order:11 },
];
seedItems(nonVegItems.map(item => ({ ...item, category_id: catMap['non-veg'], image_url:'', is_available:1 })));

// BAR & CELLAR (menu-bar.html)
const barItems = [
  { name:'Smoked Espresso Martini',          description:'House espresso, Kahlúa, house-smoked vodka infusion, three coffee beans.',                          price:595,  badge:'Roastery Cocktail',tags:'cocktail,espresso,vodka,bar',        is_featured:1, sort_order:1  },
  { name:'Alpine Botanical G&T',             description:'Tanqueray Ten, wild-foraged herb tonic, juniper, cucumber, bergamot peel.',                         price:525,  badge:'',                tags:'cocktail,gin,tonic,botanical',       is_featured:0, sort_order:2  },
  { name:'Wild Ferment Cider',               description:'Single-variety apple cider, low-intervention, natural yeast, pétillant naturel.',                   price:395,  badge:'Natural',         tags:'cider,natural,wine',                 is_featured:0, sort_order:3  },
  { name:'Biodynamic Orange Wine',           description:'Skin-contact Trebbiano, Ramato style, amber hue, tannin-driven texture.',                           price:645,  badge:'Biodynamic',      tags:'wine,orange-wine,natural',           is_featured:1, sort_order:4  },
  { name:'Oregon Pinot Noir',                description:'Willamette Valley Pinot, old-vine, bright cherry, forest floor, light tannin.',                     price:695,  badge:'Reserve',         tags:'wine,red-wine,pinot',                is_featured:0, sort_order:5  },
  { name:'House Spritz',                     description:'Aperol, house citrus shrub, sparkling water, dehydrated blood orange.',                             price:395,  badge:'Happy Hour',      tags:'cocktail,aperol,spritz',             is_featured:1, sort_order:6  },
  { name:'Negroni',                          description:'Campari, sweet vermouth, gin, hand-cut ice, expressed orange peel.',                                price:495,  badge:'Classic',         tags:'cocktail,gin,bitter,classic',        is_featured:0, sort_order:7  },
  { name:'Himalayan Mule',                   description:'House ginger beer brewed in-house, Himalayan vodka, lime, mint.',                                    price:445,  badge:'Signature',       tags:'cocktail,vodka,ginger,mule',         is_featured:0, sort_order:8  },
  { name:'Draft Craft Beer',                 description:'Local Uttarakhand microbrewery rotating tap — ask your server today.',                              price:325,  badge:'Rotating Tap',    tags:'beer,craft,draught',                 is_featured:0, sort_order:9  },
  { name:'Mocktail — Rose Lychee Cooler',    description:'Rose water, lychee, elderflower tonic, fresh mint, soda.',                                          price:275,  badge:'Mocktail',        tags:'mocktail,non-alcoholic,rose',        is_featured:0, sort_order:10 },
  { name:'Mocktail — Spiced Tamarind Soda',  description:'House tamarind shrub, black salt, ginger, chaat masala rim, sparkling water.',                      price:245,  badge:'Desi Mocktail',   tags:'mocktail,non-alcoholic,indian',      is_featured:0, sort_order:11 },
];
seedItems(barItems.map(item => ({ ...item, category_id: catMap['bar'], image_url:'', is_available:1 })));

// DESSERTS (menu-dessert.html)
const dessertItems = [
  { name:'Basque Burnt Cheesecake',          description:'Caramelised Basque-style cheesecake, vanilla bean specks, seasonal berry compote.',                 price:395,  badge:'Bestseller',      tags:'dessert,cheesecake,sweet',           is_featured:1, sort_order:1  },
  { name:'Dark Chocolate Fondant',           description:'Valrhona 70% fondant, sea-salted caramel core, vanilla bean ice cream.',                            price:425,  badge:'Warm',            tags:'dessert,chocolate,fondant',          is_featured:1, sort_order:2  },
  { name:'Mango Coconut Panna Cotta',        description:'Alphonso mango coulis, lightly set coconut cream panna cotta, toasted coconut flakes.',              price:355,  badge:'Tropical',        tags:'dessert,panna-cotta,mango',          is_featured:0, sort_order:3  },
  { name:'Tiramisu al Caffè',               description:'Savoiardi soaked in house espresso, mascarpone cream, Valrhona cocoa.',                              price:375,  badge:'Classic Italian', tags:'dessert,tiramisu,coffee',            is_featured:0, sort_order:4  },
  { name:'Gulab Jamun with Rabri',           description:'House-made gulab jamun in saffron syrup, chilled rabri, crushed pistachios.',                       price:285,  badge:'Desi Classic',    tags:'dessert,indian,mithai',              is_featured:1, sort_order:5  },
  { name:'Kulfi on a Stick',                 description:'House-churned pistachio kulfi, rose water, crushed vermicelli.',                                     price:195,  badge:'',                tags:'dessert,kulfi,indian,ice-cream',     is_featured:0, sort_order:6  },
  { name:'Crème Brûlée',                    description:'Classic French custard, Madagascar vanilla, caramelised sugar crust.',                               price:345,  badge:'Classic',         tags:'dessert,creme-brulee,french',        is_featured:0, sort_order:7  },
  { name:'Affogato',                         description:'Double espresso poured over house vanilla gelato.',                                                  price:265,  badge:'',                tags:'dessert,coffee,gelato,affogato',     is_featured:0, sort_order:8  },
];
seedItems(dessertItems.map(item => ({ ...item, category_id: catMap['desserts'], image_url:'', is_available:1 })));

// BAKERY & PASTRIES (menu-bakery.html)
const bakeryItems = [
  { name:'Cardamom Knot Bun',                description:'Scandinavian-style braided bun, green cardamom, pearl sugar, fresh daily.',                         price:185,  badge:'Baked Daily',     tags:'bakery,pastry,cardamom,veg',         is_featured:1, sort_order:1  },
  { name:'Almond Croissant',                 description:'Double-baked croissant, house frangipane, flaked almonds, icing sugar.',                            price:225,  badge:'',                tags:'bakery,croissant,almond,veg',        is_featured:0, sort_order:2  },
  { name:'Sourdough Rye Loaf (Half)',         description:'Long-fermented sourdough rye, served with cultured butter and smoked salt.',                        price:245,  badge:'Long Ferment',    tags:'bakery,bread,sourdough,veg',         is_featured:0, sort_order:3  },
  { name:'Cinnamon Raisin Babka',            description:'Laminated babka dough, cinnamon paste, golden raisin, tahini glaze.',                               price:265,  badge:'',                tags:'bakery,babka,cinnamon,veg',          is_featured:0, sort_order:4  },
  { name:'Pistachio & Rose Madeleine',       description:'Warm French madeleine, house pistachio paste, dried rose petal, house honey.',                      price:195,  badge:'French Classic',  tags:'bakery,madeleine,pistachio,veg',     is_featured:1, sort_order:5  },
  { name:'Pain au Chocolat',                 description:'All-butter puff, Valrhona dark chocolate batons.',                                                  price:215,  badge:'',                tags:'bakery,croissant,chocolate,veg',     is_featured:0, sort_order:6  },
  { name:'Sesame & Zaatar Flatbread',        description:'Wood-fired flatbread, zaatar spice blend, sesame, house olive oil.',                                price:175,  badge:'Wood-Fired',      tags:'bakery,flatbread,savoury,veg',       is_featured:0, sort_order:7  },
  { name:'Banana Walnut Loaf (Slice)',       description:'House banana bread, toasted walnuts, cream cheese swirl.',                                           price:165,  badge:'',                tags:'bakery,banana,cake,veg',             is_featured:0, sort_order:8  },
  { name:'Seasonal Fruit Tart',              description:'Buttery pâté sucrée, vanilla crème pâtissière, seasonal fresh fruits.',                             price:285,  badge:'Seasonal',        tags:'bakery,tart,fruit,veg',              is_featured:1, sort_order:9  },
];
seedItems(bakeryItems.map(item => ({ ...item, category_id: catMap['bakery'], image_url:'', is_available:1 })));

// ─── Summary ──────────────────────────────────────────────────────────────────
const totalItems = db.prepare('SELECT COUNT(*) AS cnt FROM menu_items').get().cnt;
const totalCats  = db.prepare('SELECT COUNT(*) AS cnt FROM categories').get().cnt;

console.log(`✅  Seeded ${totalCats} categories and ${totalItems} menu items.`);
console.log(`📄  Database: musafir_cafe.db`);
console.log(`\nCategory breakdown:`);
const breakdown = db.prepare(`
  SELECT c.name, COUNT(mi.id) AS items
  FROM categories c LEFT JOIN menu_items mi ON mi.category_id = c.id
  GROUP BY c.id ORDER BY c.sort_order
`).all();
for (const row of breakdown) {
  console.log(`   • ${row.name}: ${row.items} items`);
}
