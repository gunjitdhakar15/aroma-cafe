const config = {
  cafeName: 'Eraya',
  cafeSubtitle: 'Café',
  tagline: 'Bamboo · Brews · Bites',
  currency: '₹',
  taxRate: 0.05,
  estimatedPrepMinutes: 12,
  address: 'Near JECRC & Poornima University, Jaipur',
  hours: '1 PM – 1 AM',
  greeting: 'Scan · Order · Unwind',
  instagram: 'https://www.instagram.com/eraya.cafe.jaipur/',
  instagramHandle: '@eraya.cafe.jaipur',
  askAtCounter: [
    { id: 'arrabbiata-pasta', name: 'Arrabbiata Pasta', category: 'pasta', icon: 'pasta', tint: 'peach', image: '/dishes/pasta.jpg', description: 'Tangy spiced tomato sauce.' },
    { id: 'alfredo-pasta', name: 'Alfredo Pasta', category: 'pasta', icon: 'pasta', tint: 'bamboo', image: '/dishes/pasta.jpg', description: 'Rich creamy white sauce.' },
    { id: 'pink-sauce-pasta', name: 'Pink Sauce Pasta', category: 'pasta', icon: 'pasta', tint: 'berry', image: '/dishes/pasta.jpg', description: 'Creamy tomato blend.' },
  ],
};

const categories = [
  { id: 'hot-beverages', name: 'Hot Coffee', icon: 'coffee' },
  { id: 'cold-beverages', name: 'Cold Coffee', icon: 'cold' },
  { id: 'refreshers', name: 'Refreshers', icon: 'lemonade' },
  { id: 'mocktails', name: 'Mocktails', icon: 'mojito' },
  { id: 'shakes', name: 'Shakes', icon: 'shake' },
  { id: 'tea', name: 'Tea', icon: 'tea' },
  { id: 'starters', name: 'Starters', icon: 'fries' },
  { id: 'garlic-bread', name: 'Garlic Bread', icon: 'garlic' },
  { id: 'special-menu', name: 'Special Menu', icon: 'sparkle' },
  { id: 'pizza', name: 'Pizza', icon: 'pizza' },
  { id: 'sandwiches', name: 'Sandwiches', icon: 'sandwich' },
  { id: 'burgers', name: 'Burgers', icon: 'burger' },
  { id: 'pasta', name: 'Pasta', icon: 'pasta' },
];

const optionGroups = {
  coldCoffeeSize: {
    id: 'size', name: 'Size', required: true,
    options: [
      { id: 'regular', label: 'Regular', price: 0 },
      { id: 'large', label: 'Large', price: 30 },
    ],
  },
  chocoChips: {
    id: 'extras', name: 'Add-on', required: false, multiple: true,
    options: [
      { id: 'choco-chips', label: 'Choco chips', price: 10 },
    ],
  },
};

const items = [
  // Hot Beverages
  { id: 'espresso', name: 'Espresso', category: 'hot-beverages', price: 69, icon: 'coffee', tint: 'espresso', tags: ['Hot'], image: '/dishes/espresso.jpg', description: 'Rich single shot espresso.', options: [] },
  { id: 'americano', name: 'Americano', category: 'hot-beverages', price: 79, icon: 'coffee', tint: 'espresso', tags: ['Hot'], image: '/dishes/americano.jpg', description: 'Espresso lengthened with hot water.', options: [] },
  { id: 'cafe-latte', name: 'Cafe Latte', category: 'hot-beverages', price: 89, icon: 'coffee', tint: 'latte', tags: ['Hot'], image: '/dishes/cafe-latte.jpg', description: 'Smooth espresso with steamed milk.', options: [] },
  { id: 'cappuccino', name: 'Cappuccino', category: 'hot-beverages', price: 99, icon: 'coffee', tint: 'latte', tags: ['Hot'], image: '/dishes/cappuccino.jpg', description: 'Classic espresso with velvety foam.', options: [] },

  // Cold Beverages
  { id: 'iced-americano', name: 'Iced Americano', category: 'cold-beverages', price: 89, icon: 'cold', tint: 'cold', tags: ['Cold'], image: '/dishes/iced-americano.jpg', description: 'Chilled espresso over ice.', options: [] },
  { id: 'iced-latte', name: 'Iced Latte', category: 'cold-beverages', price: 99, icon: 'cold', tint: 'latte', tags: ['Cold'], image: '/dishes/iced-latte.jpg', description: 'Espresso poured over cold milk & ice.', options: [] },
  { id: 'iced-cappuccino', name: 'Iced Cappuccino', category: 'cold-beverages', price: 119, icon: 'cold', tint: 'latte', tags: ['Cold'], image: '/dishes/iced-cappuccino.jpg', description: 'Chilled espresso topped with cold foam.', options: [] },
  { id: 'iced-mocha', name: 'Iced Mocha', category: 'cold-beverages', price: 139, icon: 'mocha', tint: 'cocoa', tags: ['Cold'], image: '/dishes/iced-mocha.jpg', description: 'Espresso, cocoa & chilled milk.', options: [] },
  { id: 'irish-cream-iced-coffee', name: 'Irish Cream Iced Coffee', category: 'cold-beverages', price: 159, icon: 'cold', tint: 'bamboo', tags: ['Cold'], image: '/dishes/irish-cream-iced-coffee.jpg', description: 'Iced coffee with smooth Irish cream notes.', options: [] },
  { id: 'cosmic-berry-latte', name: 'Cosmic Berry Latte', category: 'cold-beverages', price: 179, icon: 'shake', tint: 'berry', tags: ['Cold', 'Special'], image: '/dishes/cosmic-berry-latte.jpg', featured: true, description: 'Signature berry-infused iced latte.', options: [] },
  { id: 'cold-coffee', name: 'Cold Coffee', category: 'cold-beverages', price: 89, icon: 'shake', tint: 'cocoa', tags: ['Cold'], image: '/dishes/cold-coffee.jpg', featured: true, description: 'Thick, frothy house cold coffee.', options: [optionGroups.coldCoffeeSize, optionGroups.chocoChips] },

  // Special Refreshers & Water
  { id: 'lemon-chill', name: 'Lemon Chill', category: 'refreshers', price: 129, icon: 'lemonade', tint: 'citrus', tags: ['Cold'], image: '/dishes/lemon-chill.jpg', description: 'Crisp, zesty chilled lemon cooler.', options: [] },
  { id: 'nutty-velvet', name: 'Nutty Velvet', category: 'refreshers', price: 139, icon: 'mocha', tint: 'bamboo', tags: ['Cold', 'Special'], image: '/dishes/nutty-velvet.jpg', featured: true, description: 'Hazelnut special.', options: [] },
  { id: 'tropical-escape', name: 'Tropical Escape', category: 'refreshers', price: 149, icon: 'mojito', tint: 'honey', tags: ['Cold', 'Special'], image: '/dishes/tropical-escape.jpg', description: 'Pina colada refresher.', options: [] },
  { id: 'peach-iced-tea', name: 'Peach Iced Tea', category: 'refreshers', price: 149, icon: 'lemonade', tint: 'peach', tags: ['Cold'], image: '/dishes/peach-iced-tea.jpg', description: 'Lemon & peach iced tea.', options: [] },
  { id: 'mineral-water', name: 'Mineral Water (1 litre)', category: 'refreshers', price: 30, icon: 'water', tint: 'cold', tags: ['Cold'], image: '/dishes/mineral-water.jpg', description: 'Chilled 1 litre bottled water.', options: [] },

  // Mocktails
  { id: 'classic-mint-mojito', name: 'Classic Mint Mojito', category: 'mocktails', price: 129, icon: 'mojito', tint: 'matcha', tags: ['Cold'], image: '/dishes/mint-mojito.jpg', description: 'Fresh mint, lime & sparkling fizz.', options: [] },
  { id: 'lemon-mojito', name: 'Lemon Mojito', category: 'mocktails', price: 129, icon: 'mojito', tint: 'citrus', tags: ['Cold'], image: '/dishes/lemon-chill.jpg', description: 'Tangy lemon & crushed mint fizz.', options: [] },
  { id: 'melon-bliss-mojito', name: 'Melon Bliss Mojito', category: 'mocktails', price: 129, icon: 'mojito', tint: 'peach', tags: ['Cold'], image: '/dishes/tropical-escape.jpg', description: 'Watermelon refresher.', options: [] },
  { id: 'peachy-sunset-mojito', name: 'Peachy Sunset Mojito', category: 'mocktails', price: 139, icon: 'mojito', tint: 'peach', tags: ['Cold'], image: '/dishes/peach-iced-tea.jpg', description: 'Peach mojito.', options: [] },
  { id: 'guava-fire-mojito', name: 'Guava Fire Mojito', category: 'mocktails', price: 139, icon: 'mojito', tint: 'berry', tags: ['Cold'], image: '/dishes/berry-mojito.jpg', description: 'Chilli guava sparkle.', options: [] },
  { id: 'mango-tango-mojito', name: 'Mango Tango Mojito', category: 'mocktails', price: 139, icon: 'mojito', tint: 'honey', tags: ['Cold'], image: '/dishes/mango-mojito.jpg', description: 'Spicy mango fizz.', options: [] },
  { id: 'ruby-rush-mojito', name: 'Ruby Rush Mojito', category: 'mocktails', price: 149, icon: 'mojito', tint: 'berry', tags: ['Cold'], image: '/dishes/berry-mojito.jpg', description: 'Cranberry mocktail.', options: [] },
  { id: 'passion-bloom-mojito', name: 'Passion Bloom Mojito', category: 'mocktails', price: 149, icon: 'mojito', tint: 'citrus', tags: ['Cold'], image: '/dishes/tropical-escape.jpg', description: 'Passion fruit mojito.', options: [] },

  // Shakes
  { id: 'banana-shake', name: 'Banana Shake', category: 'shakes', price: 109, icon: 'shake', tint: 'honey', tags: ['Cold'], image: '/dishes/banana-shake.jpg', description: 'Creamy blended banana shake.', options: [] },
  { id: 'strawberry-shake', name: 'Strawberry Shake', category: 'shakes', price: 119, icon: 'shake', tint: 'peach', tags: ['Cold'], image: '/dishes/strawberry-shake.jpg', description: 'Smooth strawberry milkshake.', options: [] },
  { id: 'chocolate-shake', name: 'Chocolate Shake', category: 'shakes', price: 119, icon: 'shake', tint: 'cocoa', tags: ['Cold'], image: '/dishes/chocolate-shake.jpg', description: 'Classic rich chocolate shake.', options: [] },
  { id: 'kitkat-shake', name: 'Kit-kat Shake', category: 'shakes', price: 119, icon: 'shake', tint: 'cocoa', tags: ['Cold'], image: '/dishes/chocolate-shake.jpg', description: 'Wafer crunch chocolate shake.', options: [] },
  { id: 'oreo-shake', name: 'Oreo Shake', category: 'shakes', price: 129, icon: 'shake', tint: 'espresso', tags: ['Cold'], image: '/dishes/oreo-shake.jpg', description: 'Blended Oreo cookie shake.', options: [] },
  { id: 'saffron-almond-shake', name: 'Saffron Almond Shake', category: 'shakes', price: 149, icon: 'shake', tint: 'honey', tags: ['Cold', 'Special'], image: '/dishes/saffron-almond-shake.jpg', description: 'Rich kesar badam shake.', options: [] },

  // Tea
  { id: 'adrak-masala-chai', name: 'Adrak Masala Chai', category: 'tea', price: 30, icon: 'tea', tint: 'chai', tags: ['Hot'], image: '/dishes/adrak-masala-chai.jpg', description: 'Spiced ginger house chai.', options: [] },
  { id: 'tandoori-kuhllad-chai', name: 'Tandoori Kuhllad Chai', category: 'tea', price: 40, icon: 'tea', tint: 'bamboo', tags: ['Hot'], image: '/dishes/tandoori-chai.jpg', description: 'Smoky earthen kulhad chai.', options: [] },
  { id: 'special-tandoori-chai', name: 'Special Cup Of Tandoori Chai', category: 'tea', price: 50, icon: 'tea', tint: 'chai', tags: ['Hot', 'Special'], image: '/dishes/tandoori-chai.jpg', description: 'House special smoky tandoori chai.', options: [] },
  { id: 'special-kesar-chai', name: 'Special Cup Of Kesar Chai', category: 'tea', price: 60, icon: 'tea', tint: 'honey', tags: ['Hot', 'Special'], image: '/dishes/kesar-chai.jpg', featured: true, description: 'Aromatic saffron-infused chai.', options: [] },

  // Starters
  { id: 'classic-fries', name: 'Classic Fries', category: 'starters', price: 89, icon: 'fries', tint: 'honey', tags: ['Hot'], image: '/dishes/fries.jpg', description: 'Golden crisp salted fries.', options: [] },
  { id: 'peri-peri-fries', name: 'Peri Peri Fries', category: 'starters', price: 119, icon: 'fries', tint: 'peach', tags: ['Hot'], image: '/dishes/fries.jpg', description: 'Fries dusted with zesty peri peri.', options: [] },
  { id: 'mexican-fries', name: 'Mexican Fries', category: 'starters', price: 139, icon: 'fries', tint: 'citrus', tags: ['Hot'], image: '/dishes/cheesy-fries.jpg', description: 'Loaded Mexican-spiced fries.', options: [] },

  // Garlic Bread
  { id: 'cheese-garlic-bread', name: 'Cheese Garlic Bread', category: 'garlic-bread', price: 119, icon: 'garlic', tint: 'bamboo', tags: ['Hot'], image: '/dishes/garlic-bread.jpg', description: 'Toasted garlic bread with melted cheese.', options: [] },
  { id: 'cheese-jalapeno-garlic-bread', name: 'Cheese & Jalapeno Garlic Bread', category: 'garlic-bread', price: 149, icon: 'garlic', tint: 'honey', tags: ['Hot'], image: '/dishes/garlic-bread.jpg', description: 'Cheesy garlic bread topped with jalapenos.', options: [] },
  { id: 'paneer-jalapeno-garlic-bread', name: 'Paneer & Jalapeno Stuffed Garlic Bread', category: 'garlic-bread', price: 179, icon: 'garlic', tint: 'chai', tags: ['Hot', 'Special'], image: '/dishes/garlic-bread.jpg', description: 'Stuffed with spiced paneer, cheese & jalapenos.', options: [] },

  // Special Menu
  { id: 'cream-of-tomato-soup', name: 'Cream Of Tomato Soup', category: 'special-menu', price: 109, icon: 'soup', tint: 'peach', tags: ['Hot'], image: '/dishes/tomato-soup.jpg', description: 'Warm velvety tomato soup.', options: [] },
  { id: 'cheese-corn-balls', name: 'Cheese Corn Balls', category: 'special-menu', price: 129, icon: 'bowl', tint: 'honey', tags: ['Hot'], image: '/dishes/paneer-bites.jpg', description: 'Crispy golden corn & cheese bites.', options: [] },
  { id: 'crispy-paneer-wrap', name: 'Crispy Paneer Wrap', category: 'special-menu', price: 129, icon: 'wrap', tint: 'bamboo', tags: ['Hot'], image: '/dishes/wrap.jpg', description: 'Crunchy paneer rolled with fresh veggies.', options: [] },
  { id: 'hummus-veggies-wrap', name: 'Hummus & Veggies Wrap', category: 'special-menu', price: 149, icon: 'wrap', tint: 'matcha', tags: ['Hot'], image: '/dishes/wrap.jpg', description: 'Creamy hummus & crisp seasonal greens.', options: [] },
  { id: 'paneer-65', name: 'Paneer 65', category: 'special-menu', price: 149, icon: 'bowl', tint: 'peach', tags: ['Hot'], image: '/dishes/paneer-bites.jpg', description: 'Spiced, crisp house-style paneer.', options: [] },
  { id: 'pizza-sandwich', name: 'Pizza Sandwich', category: 'special-menu', price: 169, icon: 'sandwich', tint: 'citrus', tags: ['Hot'], image: '/dishes/sandwich.jpg', description: 'Grilled sandwich loaded with pizza flavours.', options: [] },
  { id: 'cheese-cigar-rolls', name: 'Cheese Cigar Rolls', category: 'special-menu', price: 199, icon: 'garlic', tint: 'honey', tags: ['Hot', 'Special'], image: '/dishes/paneer-bites.jpg', description: 'Crisp golden rolls filled with molten cheese.', options: [] },

  // Pizza
  { id: 'margherita-pizza', name: 'Margherita Pizza', category: 'pizza', price: 279, icon: 'pizza', tint: 'peach', tags: ['Hot'], image: '/dishes/margherita-pizza.jpg', description: 'Classic tomato, mozzarella & basil.', options: [] },
  { id: 'caprese-pizza', name: 'Caprese Pizza', category: 'pizza', price: 349, icon: 'pizza', tint: 'matcha', tags: ['Hot'], image: '/dishes/margherita-pizza.jpg', description: 'Fresh tomato, cheese & aromatic herbs.', options: [] },
  { id: 'farm-feast-pizza', name: 'Farm Feast Pizza', category: 'pizza', price: 379, icon: 'pizza', tint: 'matcha', tags: ['Hot'], image: '/dishes/veggie-pizza.jpg', description: 'Loaded with garden-fresh vegetables.', options: [] },
  { id: 'botanica-mexico-pizza', name: 'Botanica Mexico Pizza', category: 'pizza', price: 379, icon: 'pizza', tint: 'citrus', tags: ['Hot'], image: '/dishes/mexican-pizza.jpg', description: 'Zesty botanical Mexican-style toppings.', options: [] },
  { id: 'pesto-exotica', name: 'Pesto Exotica', category: 'pizza', price: 389, icon: 'pizza', tint: 'matcha', tags: ['Hot'], image: '/dishes/veggie-pizza.jpg', description: 'Herb pesto base with exotic veggies.', options: [] },
  { id: 'indian-butter-paneer-pizza', name: 'Indian Butter Paneer', category: 'pizza', price: 419, icon: 'pizza', tint: 'chai', tags: ['Hot'], image: '/dishes/paneer-pizza.jpg', description: 'Creamy makhani paneer on crisp crust.', options: [] },
  { id: 'orto-pizza', name: 'Orto Pizza', category: 'pizza', price: 439, icon: 'pizza', tint: 'bamboo', tags: ['Hot'], image: '/dishes/veggie-pizza.jpg', description: 'Roasted orchard-style seasonal veggies.', options: [] },
  { id: 'quattro-stagioni-pizza', name: 'Quattro Stagioni Pizza', category: 'pizza', price: 479, icon: 'pizza', tint: 'honey', tags: ['Hot'], image: '/dishes/cheese-pizza.jpg', description: 'Four-seasons artisanal topping medley.', options: [] },
  { id: 'hawaiian-pizza', name: 'Hawaiian Pizza', category: 'pizza', price: 519, icon: 'pizza', tint: 'citrus', tags: ['Hot'], image: '/dishes/veggie-pizza.jpg', description: 'Sweet & savoury tropical classic.', options: [] },
  { id: 'fungi-pizza', name: 'Fungi Pizza', category: 'pizza', price: 549, icon: 'pizza', tint: 'espresso', tags: ['Hot'], image: '/dishes/mushroom-pizza.jpg', description: 'Savoury mushrooms & melted cheese.', options: [] },
  { id: 'the-goat-pizza', name: 'The Goat Pizza', category: 'pizza', price: 599, icon: 'pizza', tint: 'bamboo', tags: ['Hot'], image: '/dishes/cheese-pizza.jpg', description: 'Rich signature artisan cheese pizza.', options: [] },
  { id: '5-cheese-pizza', name: '5 Cheese Pizza', category: 'pizza', price: 649, icon: 'pizza', tint: 'honey', tags: ['Hot'], image: '/dishes/cheese-pizza.jpg', description: 'Indulgent five-cheese blend.', options: [] },
  { id: 'eraya-special-garden-harvest', name: 'Eraya Special Garden Harvest Pizzeria', category: 'pizza', price: 699, icon: 'pizza', tint: 'matcha', tags: ['Hot', 'Special'], image: '/dishes/garden-harvest-pizza.jpg', featured: true, description: 'Our house signature garden harvest pizza.', options: [] },

  // Sandwiches
  { id: 'veg-grilled-sandwich', name: 'Veg Grilled Sandwich', category: 'sandwiches', price: 79, icon: 'sandwich', tint: 'matcha', tags: ['Hot'], image: '/dishes/sandwich.jpg', description: 'Crisp grilled veggie sandwich.', options: [] },
  { id: 'club-sandwich', name: 'Club Sandwich', category: 'sandwiches', price: 99, icon: 'sandwich', tint: 'bamboo', tags: ['Hot'], image: '/dishes/club-sandwich.jpg', description: 'Layered toasted club classic.', options: [] },
  { id: 'mushroom-sandwich', name: 'Mushroom Sandwich', category: 'sandwiches', price: 129, icon: 'sandwich', tint: 'espresso', tags: ['Hot'], image: '/dishes/sandwich.jpg', description: 'Savoury seasoned mushroom filling.', options: [] },
  { id: 'mexican-sandwich', name: 'Mexican Sandwich', category: 'sandwiches', price: 149, icon: 'sandwich', tint: 'citrus', tags: ['Hot'], image: '/dishes/club-sandwich.jpg', description: 'Zesty Mexican-style grilled sandwich.', options: [] },
  { id: 'paneer-tikka-sandwich', name: 'Paneer Tikka Sandwich', category: 'sandwiches', price: 179, icon: 'sandwich', tint: 'chai', tags: ['Hot'], image: '/dishes/sandwich.jpg', description: 'Smoky grilled paneer tikka filling.', options: [] },

  // Burgers
  { id: 'classic-veg-burger', name: 'Classic Veg Burger', category: 'burgers', price: 79, icon: 'burger', tint: 'bamboo', tags: ['Hot'], image: '/dishes/burger.jpg', description: 'Golden veg patty with crisp lettuce.', options: [] },
  { id: 'crispy-paneer-burger', name: 'Crispy Paneer Burger', category: 'burgers', price: 119, icon: 'burger', tint: 'chai', tags: ['Hot'], image: '/dishes/paneer-burger.jpg', description: 'Crunchy spiced paneer fillet burger.', options: [] },
  { id: 'cheese-bomb-burger', name: 'Cheese Bomb Burger', category: 'burgers', price: 149, icon: 'burger', tint: 'honey', tags: ['Hot'], image: '/dishes/burger.jpg', description: 'Bursting with warm melted cheese.', options: [] },
  { id: 'fiery-burger', name: 'Fiery Burger', category: 'burgers', price: 159, icon: 'burger', tint: 'peach', tags: ['Hot'], image: '/dishes/paneer-burger.jpg', description: 'Bold, spicy house-sauce burger.', options: [] },
  { id: 'veg-shroom-burger', name: 'Veg Shroom Burger', category: 'burgers', price: 169, icon: 'burger', tint: 'espresso', tags: ['Hot'], image: '/dishes/burger.jpg', description: 'Earthy mushroom & cheese veg burger.', options: [] },
  { id: 'veg-chicha-bonita-burger', name: 'Veg Chicha Bonita Burger', category: 'burgers', price: 169, icon: 'burger', tint: 'matcha', tags: ['Hot', 'Special'], image: '/dishes/paneer-burger.jpg', description: 'Signature loaded house veg burger.', options: [] },
];

module.exports = { config, categories, items, optionGroups };
