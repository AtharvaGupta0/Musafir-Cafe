/**
 * Musafir Café — Real Database Seed Script
 * Populates the unified SQLite database with the real Musafir Café menu,
 * categories, baseline ingredients, and allergens (no fictional demo items).
 *
 * Safe to re-run: clears and re-seeds catalog tables inside a transaction.
 */
import type { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getSqlite } from "./client";

interface SeedItem {
  name: string;
  description: string;
  priceInr: number;
  badge?: string;
  tags: string;
  is_featured?: number;
  sort_order: number;
  image_url?: string;
  dietary?: string;
}

function inferDietary(slug: string, tags: string): string {
  const t = tags.toLowerCase();
  if (t.includes("vegan")) return "vegan";
  if (t.includes("plant-based") || t.includes("oat-milk")) return "dairy_free";
  if (t.includes("non-veg")) return "none";
  if (t.includes("veg") || slug === "veg-bites" || slug === "veg-mains" || slug === "bakery") {
    return "vegetarian";
  }
  return "none";
}

const categories = [
  { slug: "coffee", name: "Coffee & Drinks", description: "Single-origin espressos, pour-overs, cold brews, and botanical lattes.", icon: "coffee", page: "menu-coffee.html", sort_order: 1 },
  { slug: "teas", name: "Teas & Infusions", description: "Himalayan estate teas, wild foraged chai, and floral herbal infusions.", icon: "emoji_food_beverage", page: "menu-teas.html", sort_order: 2 },
  { slug: "veg-bites", name: "Veg Bites & Tapas", description: "Artisanal crostini, wood-fired tapas, and small sharing plates.", icon: "tapas", page: "menu-veg-bites.html", sort_order: 3 },
  { slug: "veg-mains", name: "Veg Mains & Pasta", description: "Hand-rolled pastas, saffron risottos, and mountain comfort bowls.", icon: "dinner_dining", page: "menu-veg-main.html", sort_order: 4 },
  { slug: "non-veg", name: "Non-Veg Specialties", description: "Wood-fired hearth mains, seafood, and slow-simmered classics.", icon: "kebab_dining", page: "menu-non-veg.html", sort_order: 5 },
  { slug: "bar", name: "Bar & Cellar", description: "Twilight cellar craft cocktails, natural wines, and zero-proof botanicals.", icon: "local_bar", page: "menu-bar.html", sort_order: 6 },
  { slug: "desserts", name: "Desserts & Sweets", description: "Basque cheesecake, warm chocolate fondant, and Indian mithai classics.", icon: "cake", page: "menu-dessert.html", sort_order: 7 },
  { slug: "bakery", name: "Bakery & Pastries", description: "Morning laminated pastries, cardamom knots, and long-ferment loaves.", icon: "bakery_dining", page: "menu-bakery.html", sort_order: 8 },
];

const catalog: Record<string, SeedItem[]> = {
  coffee: [
    { name: "Bidholi Oakwood Smoked Cold Brew", description: "Smoked over charred local oak embers with hints of wild Doon forest honey.", priceInr: 280, badge: "20-HR STEEP", tags: "coffee,cold-brew,iced,vegan", is_featured: 1, sort_order: 1 },
    { name: "Buransh Flower Spiced Flat White", description: "Rhododendron petal reduction with double ristretto and silky oat microfoam.", priceInr: 260, badge: "LOCAL FLORA", tags: "coffee,espresso,oat-milk,hot,plant-based", is_featured: 1, sort_order: 2 },
    { name: "Atelier Signature Cortado", description: "Double ristretto, textured oat milk, Madagascar vanilla dust.", priceInr: 295, badge: "House Hero", tags: "coffee,espresso,oat-milk,hot", is_featured: 1, sort_order: 1 },
    { name: "Smoked Brown Butter Flat White", description: "House brown butter reduction, single-origin Ethiopian beans.", priceInr: 365, badge: "Micro Batch", tags: "coffee,espresso,flat-white,hot", is_featured: 1, sort_order: 2 },
    { name: "Salted Caramel Macadamia Latte", description: "Cold foam, crushed toasted macadamia, Hawaiian sea salt.", priceInr: 395, badge: "Cold Foam", tags: "coffee,iced,latte", is_featured: 0, sort_order: 3 },
    { name: "Spanish Honey & Cinnamon Latte", description: "Wildflower honey, Ceylon cinnamon, velvety whole milk.", priceInr: 385, badge: "Raw Botanicals", tags: "coffee,espresso,botanical,hot", is_featured: 0, sort_order: 4 },
    { name: "Cardamom Rose Velvet Latte", description: "Crushed green cardamom, Damascus rose water essence, silky steamed oat milk.", priceInr: 425, badge: "Botanical Steam", tags: "coffee,espresso,botanical,plant-based,hot", is_featured: 1, sort_order: 5 },
    { name: "Single-Origin Guji Aeropress", description: "Candied bergamot, sweet red currants, clean full-bodied Aeropress extraction.", priceInr: 345, badge: "Inverted Press", tags: "coffee,pourover,filter,vegan,hot", is_featured: 0, sort_order: 6 },
    { name: "Smoked Maple Bourbon Barrel Latte", description: "Double espresso, Vermont maple syrup aged in charred oak barrels, steamed oat milk, smoked sea salt.", priceInr: 425, badge: "Bourbon Cask", tags: "coffee,espresso,specialty,plant-based,hot", is_featured: 0, sort_order: 7 },
    { name: "Spiced Hazelnut Espresso Macchiato", description: "Ristretto double pull, house-roasted hazelnut paste, velvety dollop of microfoam.", priceInr: 325, badge: "Double Pull", tags: "coffee,espresso,macchiato,hot", is_featured: 0, sort_order: 8 },
    { name: "Ethiopia Yirgacheffe Jasmine", description: "Notes of bergamot, peach nectar, jasmine bloom. Chemex / V60.", priceInr: 425, badge: "Washed Process", tags: "coffee,pourover,filter,single-origin,vegan,hot", is_featured: 1, sort_order: 9 },
    { name: "Colombia Geisha Huila", description: "Rare varietal, candied citrus, tropical papaya, silky body.", priceInr: 495, badge: "Reserve Tier", tags: "coffee,pourover,geisha,single-origin,vegan,hot", is_featured: 1, sort_order: 10 },
    { name: "Kyoto Slow Drip Cold Brew", description: "18-hour Dutch drip over ice sphere, dark chocolate finish.", priceInr: 395, badge: "18-Hour Extract", tags: "coffee,cold-brew,iced,vegan", is_featured: 1, sort_order: 11 },
    { name: "Panama Boquete Geisha Natural", description: "Jasmine blossoms, peach nectar, delicate star anise, candied tangerine peel. Kalita Wave 185.", priceInr: 575, badge: "Grand Cru", tags: "coffee,pourover,geisha,single-origin,vegan,hot", is_featured: 0, sort_order: 12 },
    { name: "Oat Milk Cascara Tonic", description: "Sun-dried cascara shell, house tonic water, oat milk foam, dried orange peel.", priceInr: 325, badge: "Cold Craft", tags: "coffee,iced,plant-based,botanical,vegan", is_featured: 0, sort_order: 13 },
    { name: "Uji Matcha Ceremonial Latte", description: "Ceremonial grade Uji matcha from Kyoto, steamed oat milk, light honey.", priceInr: 365, badge: "Ceremonial Grade", tags: "coffee,matcha,plant-based,hot", is_featured: 0, sort_order: 14 },
    { name: "Classic Espresso", description: "Double shot, 9-bar extracted, single-origin blend.", priceInr: 195, badge: "", tags: "coffee,espresso,vegan,hot", is_featured: 0, sort_order: 15 },
    { name: "Cappuccino", description: "Silky microfoam, double espresso, house whole milk.", priceInr: 245, badge: "", tags: "coffee,espresso,cappuccino,hot", is_featured: 0, sort_order: 16 },
    { name: "Cold Brew Concentrate", description: "24-hour cold steep, served over black ice, full-bodied and smooth.", priceInr: 275, badge: "", tags: "coffee,cold-brew,iced,vegan", is_featured: 0, sort_order: 17 },
  ],
  teas: [
    { name: "Kashmiri Kahwa Saffron Latte", description: "Pampore saffron, green tea botanicals, steamed milk, and crushed Mamra almonds.", priceInr: 290, badge: "SAFFRON GOLD", tags: "tea,kahwa,saffron,hot", is_featured: 1, sort_order: 1 },
    { name: "Himalayan White Silver Needle", description: "Hand-picked buds from Darjeeling, delicate honey-floral notes, brewed at 75°C.", priceInr: 325, badge: "Estate Reserve", tags: "tea,white-tea,himalayan,vegan,hot", is_featured: 1, sort_order: 1 },
    { name: "Wild Mountain Kawakawa Chai", description: "Foothills herbs, wild ginger, black pepper, cinnamon, whole spices simmered 15 min.", priceInr: 275, badge: "Wild Foraged", tags: "tea,chai,spiced,hot", is_featured: 1, sort_order: 2 },
    { name: "Osmanthus Oolong Cold Brew", description: "High mountain oolong, osmanthus flowers, cold-steeped 12 hours over ice.", priceInr: 295, badge: "Cold Steep", tags: "tea,oolong,iced,cold-brew,vegan", is_featured: 0, sort_order: 3 },
    { name: "Ceremonial Gyokuro", description: "Japanese shade-grown gyokuro, umami-forward, creamy texture.", priceInr: 395, badge: "Shade-Grown", tags: "tea,green-tea,japanese,vegan,hot", is_featured: 0, sort_order: 4 },
    { name: "Rose Hibiscus Garden Infusion", description: "Dried Damascus rose petals, Sudanese hibiscus, lemongrass, served warm or iced.", priceInr: 245, badge: "Floral Blend", tags: "tea,herbal,floral,caffeine-free,vegan", is_featured: 0, sort_order: 5 },
    { name: "Darjeeling First Flush", description: "2nd-flush Darjeeling estate, muscatel notes, golden liquor.", priceInr: 285, badge: "First Flush", tags: "tea,black-tea,darjeeling,vegan,hot", is_featured: 0, sort_order: 6 },
    { name: "Lavender Earl Grey Latte", description: "Earl Grey cold concentrate, house oat milk, dried lavender foam.", priceInr: 315, badge: "Latte Style", tags: "tea,black-tea,latte,lavender,plant-based", is_featured: 1, sort_order: 7 },
    { name: "Moringa Lemongrass Cooler", description: "Moringa powder, fresh lemongrass, house coconut water, mint.", priceInr: 265, badge: "Wellness", tags: "tea,herbal,wellness,caffeine-free,vegan,iced", is_featured: 0, sort_order: 8 },
  ],
  "veg-bites": [
    { name: "Pahadi Truffle & Wild Mushroom Toast", description: "Locally foraged Guchhi morels sautéed in hill butter atop crusty wood-fired sourdough toast.", priceInr: 340, badge: "SOURDOUGH", tags: "veg,mushroom,toast,sourdough", is_featured: 1, sort_order: 1 },
    { name: "Whipped Fig Ricotta Crostini", description: "Sheep ricotta, charred heirloom figs, crushed pistachios, wildflower thyme honey on wood-fired sourdough.", priceInr: 345, badge: "Bestseller", tags: "veg,crostini,starter", is_featured: 1, sort_order: 1 },
    { name: "Truffle Wild Rice Arancini", description: "Carnaroli rice, porcini truffle paste, Pecorino core, saffron aioli.", priceInr: 395, badge: "Truffle", tags: "veg,arancini,fried", is_featured: 1, sort_order: 2 },
    { name: "Heirloom Burrata & Peach", description: "Creamy burrata, roasted white peach, basil oil, smoked Maldon sea salt.", priceInr: 425, badge: "Summer Edition", tags: "veg,burrata,salad", is_featured: 1, sort_order: 3 },
    { name: "Charred Broccolini & Tahini", description: "Wood-roasted broccolini, house sesame tahini, chilli crisp, toasted almonds.", priceInr: 295, badge: "", tags: "veg,gluten-free,vegetable,vegan", is_featured: 0, sort_order: 4 },
    { name: "Smoked Honey Manchego Crostini", description: "Aged Manchego, house-smoked wildflower honey, candied walnuts, fresh thyme.", priceInr: 365, badge: "Cheese Board", tags: "veg,crostini,cheese", is_featured: 0, sort_order: 5 },
    { name: "Cast-Iron Marinated Olives", description: "Mixed Italian and Kalamata olives, orange zest, rosemary, coriander seed, house EVOO.", priceInr: 225, badge: "", tags: "veg,gluten-free,olives,snack,vegan", is_featured: 0, sort_order: 6 },
    { name: "Wild Mushroom Bruschetta", description: "Pan-roasted chanterelles, porcini and shiitake, whipped ricotta base, wood-fired country bread.", priceInr: 385, badge: "Foraged", tags: "veg,mushroom,bruschetta", is_featured: 0, sort_order: 7 },
    { name: "Heirloom Tomato & Stracciatella", description: "Heirloom tomatoes, stracciatella, house pesto, aged balsamic glaze.", priceInr: 355, badge: "Garden Fresh", tags: "veg,tomato,cheese,salad", is_featured: 0, sort_order: 8 },
    { name: "Roasted Beet & Goat Cheese Salad", description: "Candy-stripe beets, whipped chevre, candied pecans, blood orange vinaigrette.", priceInr: 335, badge: "", tags: "veg,salad,gluten-free,beets", is_featured: 0, sort_order: 9 },
    { name: "Crispy Paneer Tikka Skewers", description: "Marinated paneer, wood-fired, smoky yoghurt dip, chaat masala.", priceInr: 325, badge: "Desi Special", tags: "veg,paneer,indian,skewers", is_featured: 1, sort_order: 10 },
  ],
  "veg-mains": [
    { name: "Doon Valley Wood-Fired Margherita", description: "72-hour fermented dough, smoked fresh mozzarella, mountain basil, and garlic oil.", priceInr: 460, badge: "CLAY OVEN", tags: "veg,pizza,wood-fired,margherita", is_featured: 1, sort_order: 1 },
    { name: "Forest Chanterelle Pappardelle", description: "Hand-rolled pasta, foraged chanterelle & porcini, brown butter sage, shaved truffle, Pecorino.", priceInr: 545, badge: "Chef Signature", tags: "veg,pasta,truffle,featured", is_featured: 1, sort_order: 1 },
    { name: "Saffron Milanese Risotto", description: "Carnaroli rice, Acquerello 24-month aged Parmigiano-Reggiano, saffron reduction.", priceInr: 525, badge: "Classic", tags: "veg,risotto,saffron", is_featured: 1, sort_order: 2 },
    { name: "Wood-Fired Romesco Flatbread", description: "Hand-stretched flatbread, smoked romesco, roasted peppers, manchego, fresh basil.", priceInr: 445, badge: "Wood-Fired", tags: "veg,flatbread,pizza", is_featured: 0, sort_order: 3 },
    { name: "Roasted Butternut Squash Galette", description: "Flaky galette, slow-roasted squash, herbed ricotta, sage brown butter, pumpkin seeds.", priceInr: 465, badge: "Seasonal", tags: "veg,galette,squash", is_featured: 0, sort_order: 4 },
    { name: "Spinach & Ricotta Gnudi", description: "Pillowy gnudi, house ricotta, wilted spinach, lemon butter, crispy sage.", priceInr: 495, badge: "", tags: "veg,gnudi,pasta", is_featured: 0, sort_order: 5 },
    { name: "Roasted Cauliflower Steak", description: "Spiced whole roasted cauliflower, chermoula, pomegranate, hazelnut dukkah.", priceInr: 425, badge: "Vegan", tags: "veg,vegan,gluten-free,cauliflower", is_featured: 0, sort_order: 6 },
    { name: "Dal Makhani Sharing Bowl", description: "Slow-simmered black lentils 24hr, house ghee, fresh cream, buttered naan.", priceInr: 395, badge: "Desi Classic", tags: "veg,indian,lentils,dal", is_featured: 1, sort_order: 7 },
    { name: "Palak Paneer & Basmati", description: "Fresh-ground spinach gravy, house paneer, aromatic basmati rice, pickled onion.", priceInr: 375, badge: "", tags: "veg,indian,paneer,curry", is_featured: 0, sort_order: 8 },
    { name: "Shakshuka with Feta", description: "Poached eggs in spiced roasted tomato, harissa, house-made labneh, pita.", priceInr: 365, badge: "Brunch Fave", tags: "veg,eggs,shakshuka,brunch", is_featured: 0, sort_order: 9 },
    { name: "Mezze Platter (Veg)", description: "Hummus, baba ganoush, tabbouleh, stuffed vine leaves, warm pita.", priceInr: 445, badge: "Sharing", tags: "veg,mezze,middle-eastern,sharing", is_featured: 0, sort_order: 10 },
    { name: "Avocado & Heirloom Toast", description: "Sourdough, smashed avocado, heirloom cherry tomatoes, everything bagel spice.", priceInr: 325, badge: "Brunch", tags: "veg,avocado,toast,brunch,vegan", is_featured: 0, sort_order: 11 },
  ],
  "non-veg": [
    { name: "48-Hr Braised Wagyu Short Rib", description: "Slow braised wagyu, parsnip puree, blackberry reduction, charred shallots.", priceInr: 1195, badge: "Signature", tags: "non-veg,beef,wagyu,hearth", is_featured: 1, sort_order: 1 },
    { name: "Pan-Roasted Cedar Salmon", description: "Wild Pacific king salmon, cedar plank, dill crème fraîche, pickled fennel.", priceInr: 895, badge: "Wild-Caught", tags: "non-veg,fish,salmon,seafood", is_featured: 1, sort_order: 2 },
    { name: "Crispy Skin Duck Breast", description: "Dry-aged duck breast, cherry gastrique, pommes sarladaises, micro greens.", priceInr: 945, badge: "Heritage Bird", tags: "non-veg,duck,poultry,hearth", is_featured: 1, sort_order: 3 },
    { name: "Herb-Crusted Spatchcock Chicken", description: "Free-range chicken, herbes de Provence, lemon roasted garlic jus.", priceInr: 745, badge: "Rotisserie", tags: "non-veg,chicken,poultry,rotisserie", is_featured: 0, sort_order: 4 },
    { name: "Tiger Prawn & Saffron Linguine", description: "Tiger prawns, saffron bisque, house linguine, bottarga, chilli.", priceInr: 845, badge: "Seafood Special", tags: "non-veg,seafood,pasta,prawns", is_featured: 1, sort_order: 5 },
    { name: "Lamb Rump with Chimichurri", description: "New Zealand grass-fed lamb rump, herb chimichurri, whipped feta, roasted peppers.", priceInr: 995, badge: "Pasture-Raised", tags: "non-veg,lamb,hearth", is_featured: 0, sort_order: 6 },
    { name: "Chicken Tikka Masala", description: "Tandoor-roasted chicken, tomato-cream masala, house-ground spices, basmati rice.", priceInr: 425, badge: "Desi Classic", tags: "non-veg,chicken,indian,curry", is_featured: 1, sort_order: 7 },
    { name: "Butter Chicken & Naan", description: "Slow-cooked chicken in house butter sauce, fresh cream, hand-rolled naan.", priceInr: 395, badge: "", tags: "non-veg,chicken,indian,curry", is_featured: 0, sort_order: 8 },
    { name: "Lamb Seekh Kebab", description: "Minced lamb with garam masala, grilled over live charcoal, mint chutney.", priceInr: 445, badge: "Live Charcoal", tags: "non-veg,lamb,kebab,indian", is_featured: 0, sort_order: 9 },
    { name: "Prawn Moilee", description: "Coconut milk prawn curry, Malabar spices, appam.", priceInr: 525, badge: "Coastal", tags: "non-veg,seafood,curry,coconut", is_featured: 0, sort_order: 10 },
    { name: "Eggs Benedict & House Hollandaise", description: "Free-range poached eggs, smoked ham, house hollandaise, toasted sourdough.", priceInr: 365, badge: "Brunch", tags: "non-veg,eggs,brunch", is_featured: 0, sort_order: 11 },
  ],
  bar: [
    { name: "Smoked Espresso Martini", description: "House espresso, Kahlúa, house-smoked vodka infusion, three coffee beans.", priceInr: 595, badge: "Roastery Cocktail", tags: "cocktail,espresso,vodka,bar", is_featured: 1, sort_order: 1 },
    { name: "Alpine Botanical G&T", description: "Tanqueray Ten, wild-foraged herb tonic, juniper, cucumber, bergamot peel.", priceInr: 525, badge: "", tags: "cocktail,gin,tonic,botanical", is_featured: 0, sort_order: 2 },
    { name: "Wild Ferment Cider", description: "Single-variety apple cider, low-intervention, natural yeast, pétillant naturel.", priceInr: 395, badge: "Natural", tags: "cider,natural,wine,vegan", is_featured: 0, sort_order: 3 },
    { name: "Biodynamic Orange Wine", description: "Skin-contact Trebbiano, Ramato style, amber hue, tannin-driven texture.", priceInr: 645, badge: "Biodynamic", tags: "wine,orange-wine,natural,vegan", is_featured: 1, sort_order: 4 },
    { name: "Oregon Pinot Noir", description: "Willamette Valley Pinot, old-vine, bright cherry, forest floor, light tannin.", priceInr: 695, badge: "Reserve", tags: "wine,red-wine,pinot,vegan", is_featured: 0, sort_order: 5 },
    { name: "House Spritz", description: "Aperol, house citrus shrub, sparkling water, dehydrated blood orange.", priceInr: 395, badge: "Happy Hour", tags: "cocktail,aperol,spritz", is_featured: 1, sort_order: 6 },
    { name: "Negroni", description: "Campari, sweet vermouth, gin, hand-cut ice, expressed orange peel.", priceInr: 495, badge: "Classic", tags: "cocktail,gin,bitter,classic", is_featured: 0, sort_order: 7 },
    { name: "Himalayan Mule", description: "House ginger beer brewed in-house, Himalayan vodka, lime, mint.", priceInr: 445, badge: "Signature", tags: "cocktail,vodka,ginger,mule", is_featured: 0, sort_order: 8 },
    { name: "Draft Craft Beer", description: "Local Uttarakhand microbrewery rotating tap — ask your server today.", priceInr: 325, badge: "Rotating Tap", tags: "beer,craft,draught", is_featured: 0, sort_order: 9 },
    { name: "Mocktail — Rose Lychee Cooler", description: "Rose water, lychee, elderflower tonic, fresh mint, soda.", priceInr: 275, badge: "Mocktail", tags: "mocktail,non-alcoholic,rose,vegan", is_featured: 0, sort_order: 10 },
    { name: "Mocktail — Spiced Tamarind Soda", description: "House tamarind shrub, black salt, ginger, chaat masala rim, sparkling water.", priceInr: 245, badge: "Desi Mocktail", tags: "mocktail,non-alcoholic,indian,vegan", is_featured: 0, sort_order: 11 },
  ],
  desserts: [
    { name: "Basque Burnt Cheesecake", description: "Caramelised Basque-style cheesecake, vanilla bean specks, seasonal berry compote.", priceInr: 395, badge: "Bestseller", tags: "dessert,cheesecake,sweet,veg", is_featured: 1, sort_order: 1 },
    { name: "Dark Chocolate Fondant", description: "Valrhona 70% fondant, sea-salted caramel core, vanilla bean ice cream.", priceInr: 425, badge: "Warm", tags: "dessert,chocolate,fondant,veg", is_featured: 1, sort_order: 2 },
    { name: "Mango Coconut Panna Cotta", description: "Alphonso mango coulis, lightly set coconut cream panna cotta, toasted coconut flakes.", priceInr: 355, badge: "Tropical", tags: "dessert,panna-cotta,mango,vegan", is_featured: 0, sort_order: 3 },
    { name: "Tiramisu al Caffè", description: "Savoiardi soaked in house espresso, mascarpone cream, Valrhona cocoa.", priceInr: 375, badge: "Classic Italian", tags: "dessert,tiramisu,coffee,veg", is_featured: 0, sort_order: 4 },
    { name: "Gulab Jamun with Rabri", description: "House-made gulab jamun in saffron syrup, chilled rabri, crushed pistachios.", priceInr: 285, badge: "Desi Classic", tags: "dessert,indian,mithai,veg", is_featured: 1, sort_order: 5 },
    { name: "Kulfi on a Stick", description: "House-churned pistachio kulfi, rose water, crushed vermicelli.", priceInr: 195, badge: "", tags: "dessert,kulfi,indian,ice-cream,veg", is_featured: 0, sort_order: 6 },
    { name: "Crème Brûlée", description: "Classic French custard, Madagascar vanilla, caramelised sugar crust.", priceInr: 345, badge: "Classic", tags: "dessert,creme-brulee,french,veg", is_featured: 0, sort_order: 7 },
    { name: "Affogato", description: "Double espresso poured over house vanilla gelato.", priceInr: 265, badge: "", tags: "dessert,coffee,gelato,affogato,veg", is_featured: 0, sort_order: 8 },
  ],
  bakery: [
    { name: "Cardamom Knot Bun", description: "Scandinavian-style braided bun, green cardamom, pearl sugar, fresh daily.", priceInr: 185, badge: "Baked Daily", tags: "bakery,pastry,cardamom,veg", is_featured: 1, sort_order: 1 },
    { name: "Almond Croissant", description: "Double-baked croissant, house frangipane, flaked almonds, icing sugar.", priceInr: 225, badge: "", tags: "bakery,croissant,almond,veg", is_featured: 0, sort_order: 2 },
    { name: "Sourdough Rye Loaf (Half)", description: "Long-fermented sourdough rye, served with cultured butter and smoked salt.", priceInr: 245, badge: "Long Ferment", tags: "bakery,bread,sourdough,veg", is_featured: 0, sort_order: 3 },
    { name: "Cinnamon Raisin Babka", description: "Laminated babka dough, cinnamon paste, golden raisin, tahini glaze.", priceInr: 265, badge: "", tags: "bakery,babka,cinnamon,veg", is_featured: 0, sort_order: 4 },
    { name: "Pistachio & Rose Madeleine", description: "Warm French madeleine, house pistachio paste, dried rose petal, house honey.", priceInr: 195, badge: "French Classic", tags: "bakery,madeleine,pistachio,veg", is_featured: 1, sort_order: 5 },
    { name: "Pain au Chocolat", description: "All-butter puff, Valrhona dark chocolate batons.", priceInr: 215, badge: "", tags: "bakery,croissant,chocolate,veg", is_featured: 0, sort_order: 6 },
    { name: "Sesame & Zaatar Flatbread", description: "Wood-fired flatbread, zaatar spice blend, sesame, house olive oil.", priceInr: 175, badge: "Wood-Fired", tags: "bakery,flatbread,savoury,veg", is_featured: 0, sort_order: 7 },
    { name: "Banana Walnut Loaf (Slice)", description: "House banana bread, toasted walnuts, cream cheese swirl.", priceInr: 165, badge: "", tags: "bakery,banana,cake,veg", is_featured: 0, sort_order: 8 },
    { name: "Seasonal Fruit Tart", description: "Buttery pâté sucrée, vanilla crème pâtissière, seasonal fresh fruits.", priceInr: 285, badge: "Seasonal", tags: "bakery,tart,fruit,veg", is_featured: 1, sort_order: 9 },
  ],
};

const baseIngredients = [
  "Arabica coffee",
  "Oat milk",
  "Whole milk",
  "Green cardamom",
  "Darjeeling tea",
  "Wheat flour",
  "Butter",
  "Eggs",
  "Pistachio",
  "Almond",
  "Walnut",
  "Sesame",
  "Ricotta / Dairy cheese",
  "Saffron",
  "Chocolate",
];

const baseAllergens = [
  "Dairy",
  "Tree Nuts",
  "Gluten",
  "Eggs",
  "Sesame",
  "Shellfish",
];

const poolsMap: Record<string, string[]> = {
  "coffee": [
    "/images/menu/coffee-001.jpg",
    "/images/menu/coffee-002.jpg",
    "/images/menu/coffee-003.jpg",
    "/images/menu/coffee-004.jpg",
    "/images/menu/coffee-005.jpg",
    "/images/menu/coffee-006.jpg",
    "/images/menu/coffee-008.jpg",
    "/images/menu/coffee-009.jpg"
  ],
  "teas": [
    "/images/menu/teas-010.jpg",
    "/images/menu/teas-011.jpg",
    "/images/menu/teas-012.jpg",
    "/images/menu/teas-013.jpg",
    "/images/menu/teas-014.jpg",
    "/images/menu/teas-015.jpg",
    "/images/menu/teas-016.jpg",
    "/images/menu/teas-017.jpg",
    "/images/menu/teas-018.jpg",
    "/images/menu/teas-019.jpg",
    "/images/menu/teas-020.jpg",
    "/images/menu/teas-021.jpg",
    "/images/menu/teas-022.jpg",
    "/images/menu/teas-023.jpg",
    "/images/menu/teas-024.jpg",
    "/images/menu/teas-025.jpg",
    "/images/menu/teas-026.jpg",
    "/images/menu/teas-027.jpg",
    "/images/menu/teas-028.jpg",
    "/images/menu/teas-029.jpg",
    "/images/menu/teas-030.jpg",
    "/images/menu/teas-031.jpg",
    "/images/menu/teas-032.jpg",
    "/images/menu/teas-033.jpg",
    "/images/menu/teas-034.jpg",
    "/images/menu/teas-035.jpg",
    "/images/menu/teas-036.jpg",
    "/images/menu/teas-037.jpg",
    "/images/menu/teas-038.jpg"
  ],
  "veg-bites": [
    "/images/menu/veg-bites-039.jpg",
    "/images/menu/veg-bites-040.jpg",
    "/images/menu/veg-bites-041.jpg",
    "/images/menu/veg-bites-042.jpg",
    "/images/menu/veg-bites-043.jpg",
    "/images/menu/veg-bites-044.jpg",
    "/images/menu/veg-bites-045.jpg",
    "/images/menu/veg-bites-046.jpg",
    "/images/menu/veg-bites-047.jpg",
    "/images/menu/veg-bites-048.jpg",
    "/images/menu/veg-bites-049.jpg",
    "/images/menu/veg-bites-050.jpg",
    "/images/menu/veg-bites-051.jpg",
    "/images/menu/veg-bites-052.jpg",
    "/images/menu/veg-bites-053.jpg",
    "/images/menu/veg-bites-054.jpg",
    "/images/menu/veg-bites-055.jpg",
    "/images/menu/veg-bites-056.jpg",
    "/images/menu/veg-bites-057.jpg",
    "/images/menu/veg-bites-058.jpg",
    "/images/menu/veg-bites-059.jpg",
    "/images/menu/veg-bites-060.jpg",
    "/images/menu/veg-bites-061.jpg",
    "/images/menu/veg-bites-062.jpg",
    "/images/menu/veg-bites-063.jpg",
    "/images/menu/veg-bites-064.jpg",
    "/images/menu/veg-bites-065.jpg",
    "/images/menu/veg-bites-066.jpg",
    "/images/menu/veg-bites-067.jpg"
  ],
  "veg-mains": [
    "/images/menu/veg-mains-068.jpg",
    "/images/menu/veg-mains-069.jpg",
    "/images/menu/veg-mains-070.jpg",
    "/images/menu/veg-mains-071.jpg",
    "/images/menu/veg-mains-072.jpg",
    "/images/menu/veg-mains-073.jpg",
    "/images/menu/veg-mains-074.jpg",
    "/images/menu/veg-mains-075.jpg",
    "/images/menu/veg-mains-076.jpg",
    "/images/menu/veg-mains-077.jpg",
    "/images/menu/veg-mains-078.jpg",
    "/images/menu/veg-mains-079.jpg",
    "/images/menu/veg-mains-080.jpg"
  ],
  "non-veg": [
    "/images/menu/non-veg-081.jpg",
    "/images/menu/non-veg-082.jpg",
    "/images/menu/non-veg-083.jpg",
    "/images/menu/non-veg-084.jpg",
    "/images/menu/non-veg-085.jpg",
    "/images/menu/non-veg-086.jpg",
    "/images/menu/non-veg-087.jpg",
    "/images/menu/non-veg-088.jpg",
    "/images/menu/non-veg-089.jpg",
    "/images/menu/non-veg-090.jpg",
    "/images/menu/non-veg-091.jpg",
    "/images/menu/non-veg-092.jpg",
    "/images/menu/non-veg-093.jpg",
    "/images/menu/non-veg-094.jpg",
    "/images/menu/non-veg-095.jpg",
    "/images/menu/non-veg-096.jpg",
    "/images/menu/non-veg-097.jpg",
    "/images/menu/non-veg-098.jpg",
    "/images/menu/non-veg-099.jpg",
    "/images/menu/non-veg-100.jpg",
    "/images/menu/non-veg-101.jpg",
    "/images/menu/non-veg-102.jpg",
    "/images/menu/non-veg-103.jpg",
    "/images/menu/non-veg-104.jpg",
    "/images/menu/non-veg-105.jpg",
    "/images/menu/non-veg-106.jpg",
    "/images/menu/non-veg-107.jpg",
    "/images/menu/non-veg-108.jpg"
  ],
  "bar": [
    "/images/menu/bar-109.jpg",
    "/images/menu/bar-110.jpg",
    "/images/menu/bar-111.jpg",
    "/images/menu/bar-112.jpg",
    "/images/menu/bar-113.jpg",
    "/images/menu/bar-114.jpg",
    "/images/menu/bar-115.jpg",
    "/images/menu/bar-116.jpg",
    "/images/menu/bar-117.jpg",
    "/images/menu/bar-118.jpg"
  ],
  "desserts": [
    "/images/menu/desserts-119.jpg",
    "/images/menu/desserts-120.jpg",
    "/images/menu/desserts-121.jpg",
    "/images/menu/desserts-122.jpg",
    "/images/menu/desserts-123.jpg",
    "/images/menu/desserts-124.jpg",
    "/images/menu/desserts-125.jpg",
    "/images/menu/desserts-126.jpg",
    "/images/menu/desserts-127.jpg",
    "/images/menu/desserts-128.jpg",
    "/images/menu/desserts-129.jpg",
    "/images/menu/desserts-130.jpg",
    "/images/menu/desserts-131.jpg",
    "/images/menu/desserts-132.jpg",
    "/images/menu/desserts-133.jpg",
    "/images/menu/desserts-134.jpg",
    "/images/menu/desserts-135.jpg",
    "/images/menu/desserts-136.jpg",
    "/images/menu/desserts-137.jpg",
    "/images/menu/desserts-138.jpg",
    "/images/menu/desserts-139.jpg",
    "/images/menu/desserts-140.jpg",
    "/images/menu/desserts-141.jpg",
    "/images/menu/desserts-142.jpg",
    "/images/menu/desserts-143.jpg",
    "/images/menu/desserts-144.jpg",
    "/images/menu/desserts-145.jpg",
    "/images/menu/desserts-146.jpg",
    "/images/menu/desserts-147.jpg",
    "/images/menu/desserts-148.jpg",
    "/images/menu/desserts-149.jpg",
    "/images/menu/desserts-150.jpg",
    "/images/menu/desserts-151.jpg",
    "/images/menu/desserts-152.jpg",
    "/images/menu/desserts-153.jpg",
    "/images/menu/desserts-154.jpg",
    "/images/menu/desserts-155.jpg"
  ],
  "bakery": [
    "/images/menu/bakery-156.jpg",
    "/images/menu/bakery-157.jpg",
    "/images/menu/bakery-158.jpg",
    "/images/menu/bakery-159.jpg",
    "/images/menu/bakery-160.jpg",
    "/images/menu/bakery-161.jpg",
    "/images/menu/bakery-162.jpg",
    "/images/menu/bakery-163.jpg",
    "/images/menu/bakery-164.jpg",
    "/images/menu/bakery-165.jpg",
    "/images/menu/bakery-166.jpg",
    "/images/menu/bakery-167.jpg",
    "/images/menu/bakery-168.jpg",
    "/images/menu/bakery-169.jpg",
    "/images/menu/bakery-170.jpg",
    "/images/menu/bakery-171.jpg",
    "/images/menu/bakery-172.jpg",
    "/images/menu/bakery-173.jpg",
    "/images/menu/bakery-174.jpg",
    "/images/menu/bakery-175.jpg",
    "/images/menu/bakery-176.jpg",
    "/images/menu/bakery-177.jpg"
  ]
};
export function seedDatabase(db: DatabaseSync): { categories: number; products: number } {
  const slugCounters: Record<string, number> = Object.fromEntries(
    Object.keys(poolsMap).map((k) => [k, 0])
  );

  db.exec("BEGIN");
  try {
    db.exec(`
      DELETE FROM transaction_items;
      DELETE FROM sales_transactions;
      DELETE FROM product_allergens;
      DELETE FROM product_ingredients;
      DELETE FROM products;
      DELETE FROM categories;
      DELETE FROM allergens;
      DELETE FROM ingredients;
    `);

    const insertCat = db.prepare(`
      INSERT INTO categories (slug, name, description, icon, page, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertProduct = db.prepare(`
      INSERT INTO products
        (category_id, name, description, price_cents, badge, tags, image_url, available, is_featured, dietary_classification, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);

    const catIds: Record<string, number> = {};
    for (const c of categories) {
      const info = insertCat.run(c.slug, c.name, c.description, c.icon, c.page, c.sort_order);
      catIds[c.slug] = Number(info.lastInsertRowid);
    }

    let count = 0;
    for (const [slug, items] of Object.entries(catalog)) {
      const categoryId = catIds[slug];
      for (const item of items) {
        const dietary = item.dietary ?? inferDietary(slug, item.tags);
        const pool = poolsMap[slug] || [];
        const imgUrl = item.image_url || (pool.length ? pool[slugCounters[slug]++ % pool.length] : "");
        insertProduct.run(
          categoryId,
          item.name,
          item.description,
          item.priceInr * 100,
          item.badge ?? "",
          item.tags,
          imgUrl,
          item.is_featured ?? 0,
          dietary,
          item.sort_order
        );
        count++;
      }
    }

    const insertIng = db.prepare("INSERT INTO ingredients (name) VALUES (?)");
    for (const name of baseIngredients) {
      insertIng.run(name);
    }

    const insertAllergen = db.prepare("INSERT INTO allergens (name) VALUES (?)");
    for (const name of baseAllergens) {
      insertAllergen.run(name);
    }

    db.exec("COMMIT");
    return { categories: categories.length, products: count };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/**
 * Populate the database with the real Musafir Café menu only if it is empty
 * (e.g., fresh Render ephemeral/persistent disk on first startup).
 */
export function ensureDatabasePopulated(db: DatabaseSync): boolean {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM products").get() as { cnt?: number } | undefined;
  if (row && Number(row.cnt) > 0) {
    return false;
  }
  const { categories: catCount, products: prodCount } = seedDatabase(db);
  console.log(`[musafir] db: Auto-seeded ${catCount} categories and ${prodCount} menu items.`);
  return true;
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  resolve(process.argv[1]!) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  try {
    const db = getSqlite();
    const { categories: catCount, products: prodCount } = seedDatabase(db);
    console.log(`Seeded ${catCount} categories and ${prodCount} real Musafir Café menu items into musafir_cafe.db.`);
  } catch (err) {
    console.error("Failed to seed database:", err);
    process.exit(1);
  }
}
