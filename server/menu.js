const config = {
  cafeName: 'Aroma',
  tagline: 'Good coffee, better mornings',
  currency: '₹',
  taxRate: 0.05,
  estimatedPrepMinutes: 8,
  address: '42 Linden Street, Koramangala',
  greeting: 'Scan · Order · Sip',
};

const categories = [
  { id: 'coffee', name: 'Coffee', icon: 'coffee' },
  { id: 'tea', name: 'Tea & Coolers', icon: 'tea' },
  { id: 'brunch', name: 'Breakfast', icon: 'pancakes' },
  { id: 'bakery', name: 'Bakery', icon: 'croissant' },
  { id: 'plates', name: 'Plates', icon: 'sandwich' },
  { id: 'desserts', name: 'Desserts', icon: 'cake' },
];

const optionGroups = {
  size: {
    id: 'size',
    name: 'Size',
    required: true,
    options: [
      { id: 'regular', label: 'Regular', price: 0 },
      { id: 'large', label: 'Large', price: 60 },
    ],
  },
  milk: {
    id: 'milk',
    name: 'Milk',
    required: true,
    options: [
      { id: 'whole', label: 'Whole', price: 0 },
      { id: 'oat', label: 'Oat', price: 50 },
      { id: 'almond', label: 'Almond', price: 50 },
      { id: 'black', label: 'None', price: 0 },
    ],
  },
  sweetness: {
    id: 'sweetness',
    name: 'Sweetness',
    required: true,
    options: [
      { id: 'normal', label: 'Regular', price: 0 },
      { id: 'less', label: 'Less', price: 0 },
      { id: 'none', label: 'None', price: 0 },
    ],
  },
  extras: {
    id: 'extras',
    name: 'Extras',
    required: false,
    multiple: true,
    options: [
      { id: 'shot', label: 'Extra shot', price: 40 },
      { id: 'whip', label: 'Cream', price: 35 },
      { id: 'syrup', label: 'Vanilla', price: 30 },
    ],
  },
  bread: {
    id: 'bread',
    name: 'Bread',
    required: true,
    options: [
      { id: 'sourdough', label: 'Sourdough', price: 0 },
      { id: 'ciabatta', label: 'Ciabatta', price: 0 },
      { id: 'glutenfree', label: 'Gluten-free', price: 60 },
    ],
  },
};

const items = [
  {
    id: 'espresso', name: 'Espresso', category: 'coffee', price: 140,
    icon: 'coffee', tint: 'espresso', tags: ['Hot', 'Veg'],
    description: 'Double shot · cocoa & hazelnut.',
    options: [optionGroups.extras],
  },
  {
    id: 'cappuccino', name: 'Cappuccino', category: 'coffee', price: 190,
    icon: 'coffee', tint: 'latte', tags: ['Bestseller', 'Hot', 'Veg'],
    description: 'Silky foam · double espresso.',
    options: [optionGroups.size, optionGroups.milk, optionGroups.extras],
  },
  {
    id: 'latte', name: 'House Latte', category: 'coffee', price: 210,
    icon: 'mocha', tint: 'latte', tags: ['Hot', 'Veg'],
    description: 'Smooth espresso & steamed milk.',
    options: [optionGroups.size, optionGroups.milk, optionGroups.extras],
  },
  {
    id: 'cold-brew', name: 'Cold Brew', category: 'coffee', price: 230,
    icon: 'cold', tint: 'cold', tags: ['Cold', 'Vegan'],
    description: '18-hour steep · naturally sweet.',
    options: [optionGroups.size, optionGroups.extras],
  },
  {
    id: 'mocha', name: 'Dark Mocha', category: 'coffee', price: 250,
    icon: 'mocha', tint: 'cocoa', tags: ['Hot', 'Bestseller', 'Veg'],
    description: 'Dark chocolate & espresso.',
    options: [optionGroups.size, optionGroups.milk, optionGroups.extras],
  },
  {
    id: 'masala-chai', name: 'Masala Chai', category: 'tea', price: 150,
    icon: 'tea', tint: 'chai', tags: ['Hot', 'Veg'],
    description: 'Assam tea · cardamom & ginger.',
    options: [optionGroups.size, optionGroups.milk],
  },
  {
    id: 'matcha', name: 'Matcha Latte', category: 'tea', price: 260,
    icon: 'matcha', tint: 'matcha', tags: ['Veg'],
    description: 'Ceremonial Uji matcha.',
    options: [optionGroups.size, optionGroups.milk, optionGroups.sweetness],
  },
  {
    id: 'lemonade', name: 'Mint Lemonade', category: 'tea', price: 180,
    icon: 'lemonade', tint: 'citrus', tags: ['Cold', 'Vegan'],
    description: 'Fresh lemon, mint & basil.',
    options: [optionGroups.size, optionGroups.sweetness],
  },
  {
    id: 'iced-tea', name: 'Peach Iced Tea', category: 'tea', price: 170,
    icon: 'cold', tint: 'peach', tags: ['Cold', 'Vegan'],
    description: 'Black tea & ripe peach.',
    options: [optionGroups.size, optionGroups.sweetness],
  },
  {
    id: 'pancakes', name: 'Pancake Stack', category: 'brunch', price: 290,
    icon: 'pancakes', tint: 'honey', tags: ['Bestseller', 'Veg'],
    description: 'Maple syrup, butter & berries.',
    options: [optionGroups.extras],
  },
  {
    id: 'avocado-toast', name: 'Avo Toast', category: 'brunch', price: 320,
    icon: 'avocado', tint: 'matcha', tags: ['Vegan'],
    description: 'Avocado, chilli & lemon.',
    options: [optionGroups.bread, optionGroups.extras],
  },
  {
    id: 'eggs-benedict', name: 'Eggs Florentine', category: 'brunch', price: 360,
    icon: 'eggs', tint: 'honey', tags: ['Non-veg'],
    description: 'Poached eggs, spinach & hollandaise.',
    options: [optionGroups.bread],
  },
  {
    id: 'granola', name: 'Berry Yoghurt Bowl', category: 'brunch', price: 270,
    icon: 'bowl', tint: 'berry', tags: ['Veg'],
    description: 'Granola, berries & honey.',
    options: [],
  },
  {
    id: 'croissant', name: 'Butter Croissant', category: 'bakery', price: 160,
    icon: 'croissant', tint: 'honey', tags: ['Bestseller', 'Veg'],
    description: 'Flaky, baked fresh daily.',
    options: [],
  },
  {
    id: 'pain-au-chocolat', name: 'Pain au Chocolat', category: 'bakery', price: 190,
    icon: 'croissant', tint: 'cocoa', tags: ['Veg'],
    description: 'Buttery pastry & dark chocolate.',
    options: [],
  },
  {
    id: 'cinnamon-roll', name: 'Cinnamon Roll', category: 'bakery', price: 180,
    icon: 'roll', tint: 'chai', tags: ['Veg'],
    description: 'Cinnamon, cardamom & glaze.',
    options: [],
  },
  {
    id: 'banana-bread', name: 'Banana Bread', category: 'bakery', price: 150,
    icon: 'bread', tint: 'honey', tags: ['Veg'],
    description: 'Toasted with walnuts & butter.',
    options: [],
  },
  {
    id: 'sandwich', name: 'Veg Panini', category: 'plates', price: 310,
    icon: 'sandwich', tint: 'matcha', tags: ['Veg'],
    description: 'Roasted veg, pesto & mozzarella.',
    options: [optionGroups.bread],
  },
  {
    id: 'chicken-panini', name: 'Chicken Panini', category: 'plates', price: 360,
    icon: 'sandwich', tint: 'peach', tags: ['Non-veg'],
    description: 'Chicken, onion & mint chutney.',
    options: [optionGroups.bread],
  },
  {
    id: 'fries', name: 'Truffle Fries', category: 'plates', price: 220,
    icon: 'fries', tint: 'honey', tags: ['Bestseller', 'Veg'],
    description: 'Truffle oil, parmesan & parsley.',
    options: [],
  },
  {
    id: 'soup', name: 'Tomato Soup', category: 'plates', price: 240,
    icon: 'soup', tint: 'peach', tags: ['Veg', 'Vegan'],
    description: 'Roasted tomato & basil.',
    options: [],
  },
  {
    id: 'tiramisu', name: 'Tiramisu', category: 'desserts', price: 280,
    icon: 'cake', tint: 'cocoa', tags: ['Bestseller', 'Veg'],
    description: 'Espresso & mascarpone.',
    options: [],
  },
  {
    id: 'brownie', name: 'Fudge Brownie', category: 'desserts', price: 290,
    icon: 'brownie', tint: 'cocoa', tags: ['Hot', 'Veg'],
    description: 'Warm brownie & vanilla scoop.',
    options: [],
  },
  {
    id: 'cheesecake', name: 'Berry Cheesecake', category: 'desserts', price: 300,
    icon: 'cake', tint: 'berry', tags: ['Veg'],
    description: 'Baked cheesecake & berry compote.',
    options: [],
  },
];

module.exports = { config, categories, items, optionGroups };
