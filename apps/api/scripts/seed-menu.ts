import type { Additive, Allergen, LocalizedText, OptionGroup, Tag } from '@trishul/shared';
import { randomUUID } from 'node:crypto';
import type { Db } from '../src/db/client.ts';
import { categories, items, tables } from '../src/db/schema.ts';

interface Dish { name: LocalizedText; text?: LocalizedText; price: number; drink?: boolean; deposit?: number; allergens?: Allergen[]; additives?: Additive[]; tags?: Tag[]; groups?: OptionGroup[]; soldOut?: boolean }
const t = (de: string, en: string): LocalizedText => ({ de, en });
const group = (name: LocalizedText, min: number, max: number, options: [LocalizedText, number][]): OptionGroup =>
  ({ id: randomUUID(), name, min, max, options: options.map(([label, priceCents]) => ({ id: randomUUID(), name: label, priceCents })) });

const menus: Record<string, [LocalizedText, Dish[]][]> = {
  lindenhof: [
    [t('Vorspeisen', 'Starters'), [
      { name: t('Kartoffelsuppe', 'Potato soup'), text: t('Mit Majoran und geröstetem Brot', 'With marjoram and toasted bread'), price: 690, allergens: ['gluten', 'celery', 'milk'], tags: ['vegetarian'], groups: [group(t('Dazu', 'Add'), 0, 2, [[t('Wiener Würstchen', 'Vienna sausage'), 220], [t('Extra Brot', 'Extra bread'), 100]])] },
      { name: t('Feldsalat', 'Lamb’s lettuce'), text: t('Birne, Walnüsse, Senfdressing', 'Pear, walnuts, mustard dressing'), price: 890, allergens: ['nuts', 'mustard', 'sulphites'], tags: ['vegan'] },
      { name: t('Obatzda', 'Obatzda cheese spread'), text: t('Mit Radieschen und Laugenbrezel', 'With radishes and a soft pretzel'), price: 950, allergens: ['milk', 'gluten'], tags: ['vegetarian'] },
    ]],
    [t('Hauptgerichte', 'Main courses'), [
      { name: t('Wiener Schnitzel', 'Wiener schnitzel'), text: t('Vom Kalb, mit Zitrone und Preiselbeeren', 'Veal, with lemon and lingonberries'), price: 2290, allergens: ['gluten', 'eggs', 'milk'], groups: [
        group(t('Beilage', 'Side'), 1, 1, [[t('Bratkartoffeln', 'Fried potatoes'), 0], [t('Pommes frites', 'French fries'), 0], [t('Kartoffel-Gurken-Salat', 'Potato and cucumber salad'), 50]]),
        group(t('Extras', 'Extras'), 0, 2, [[t('Rahmsoße', 'Cream sauce'), 250], [t('Beilagensalat', 'Side salad'), 390]])] },
      { name: t('Käsespätzle', 'Cheese spaetzle'), text: t('Bergkäse und Röstzwiebeln', 'Mountain cheese and crispy onions'), price: 1490, allergens: ['gluten', 'eggs', 'milk'], tags: ['vegetarian'], groups: [group(t('Größe', 'Size'), 1, 1, [[t('Normal', 'Regular'), 0], [t('Groß', 'Large'), 300]])] },
      { name: t('Rinderroulade', 'Beef roulade'), text: t('Mit Rotkohl und Kartoffelklößen', 'With red cabbage and potato dumplings'), price: 2150, allergens: ['mustard', 'celery', 'sulphites', 'gluten'], additives: ['preservative'] },
      { name: t('Linsenbraten', 'Lentil roast'), text: t('Pilzsoße und Wurzelgemüse', 'Mushroom gravy and root vegetables'), price: 1590, allergens: ['soy', 'celery'], tags: ['vegan'] },
      { name: t('Forelle Müllerin', 'Trout meunière'), text: t('In Butter gebraten, mit Petersilienkartoffeln', 'Fried in butter, with parsley potatoes'), price: 2090, allergens: ['fish', 'gluten', 'milk'], soldOut: true },
    ]],
    [t('Nachspeisen', 'Desserts'), [
      { name: t('Apfelstrudel', 'Apple strudel'), text: t('Warm, mit Vanillesoße', 'Warm, with vanilla sauce'), price: 750, allergens: ['gluten', 'milk', 'eggs', 'nuts'], tags: ['vegetarian'] },
      { name: t('Rote Grütze', 'Red berry compote'), text: t('Mit Haferschaum', 'With oat foam'), price: 620, allergens: ['gluten'], tags: ['vegan'] },
    ]],
    [t('Getränke', 'Drinks'), [
      { name: t('Apfelschorle 0,5 l', 'Apple spritzer 0.5 l'), price: 420, drink: true },
      { name: t('Mineralwasser 0,5 l', 'Mineral water 0.5 l'), text: t('In der Pfandflasche', 'In a returnable bottle'), price: 290, drink: true, deposit: 15, groups: [group(t('Sorte', 'Type'), 1, 1, [[t('Still', 'Still'), 0], [t('Sprudel', 'Sparkling'), 0]])] },
      { name: t('Helles vom Fass 0,5 l', 'Draught lager 0.5 l'), price: 480, drink: true, allergens: ['gluten'] },
      { name: t('Filterkaffee', 'Filter coffee'), price: 290, drink: true, additives: ['caffeine'] },
    ]],
  ],
  'mango-tree': [
    [t('Vorspeisen', 'Starters'), [
      { name: t('Sommerrollen', 'Summer rolls'), text: t('Mango, Minze, Erdnusssoße', 'Mango, mint, peanut sauce'), price: 690, allergens: ['peanuts', 'soy'], tags: ['vegan'] },
      { name: t('Tom Kha', 'Tom kha'), text: t('Kokossuppe mit Galgant', 'Coconut soup with galangal'), price: 750, allergens: ['fish'], tags: ['spicy'], groups: [group(t('Mit', 'With'), 1, 1, [[t('Tofu', 'Tofu'), 0], [t('Hähnchen', 'Chicken'), 100], [t('Garnelen', 'Prawns'), 200]])] },
    ]],
    [t('Currys', 'Curries'), [
      { name: t('Grünes Curry', 'Green curry'), text: t('Thai-Basilikum, Bambus, Jasminreis', 'Thai basil, bamboo, jasmine rice'), price: 1390, allergens: ['fish', 'crustaceans'], tags: ['spicy'], groups: [
        group(t('Mit', 'With'), 1, 1, [[t('Tofu', 'Tofu'), 0], [t('Hähnchen', 'Chicken'), 150], [t('Rind', 'Beef'), 250]]),
        group(t('Schärfe', 'Heat'), 1, 1, [[t('Mild', 'Mild'), 0], [t('Mittel', 'Medium'), 0], [t('Scharf', 'Hot'), 0]])] },
      { name: t('Massaman-Curry', 'Massaman curry'), text: t('Kartoffeln, Erdnüsse, Zimt', 'Potatoes, peanuts, cinnamon'), price: 1490, allergens: ['peanuts', 'fish'] },
      { name: t('Mango-Curry', 'Mango curry'), text: t('Süßkartoffel und Cashews', 'Sweet potato and cashews'), price: 1350, allergens: ['nuts'], tags: ['vegan'] },
    ]],
    [t('Getränke', 'Drinks'), [
      { name: t('Mango-Lassi', 'Mango lassi'), price: 490, drink: true, allergens: ['milk'], tags: ['vegetarian'] },
      { name: t('Thai-Eistee', 'Thai iced tea'), price: 450, drink: true, allergens: ['milk'], additives: ['caffeine', 'colouring'] },
      { name: t('Cola 0,33 l', 'Cola 0.33 l'), price: 320, drink: true, deposit: 15, additives: ['caffeine', 'colouring'] },
    ]],
  ],
};

/** Adds a fictional menu and tables to one demo restaurant. */
export async function seedMenu(db: Db, restaurantId: string, slug: string) {
  for (const [position, [name, dishes]] of menus[slug]!.entries()) {
    const [category] = await db.insert(categories).values({ restaurantId, name, position }).returning();
    await db.insert(items).values(dishes.map((d, i) => ({
      restaurantId, categoryId: category!.id, position: i, name: d.name, description: d.text ?? t('', ''), priceCents: d.price,
      // Food is 7 % and drinks 19 % in German restaurants. A tax adviser should confirm each item.
      vatRate: d.drink ? 19 : 7, depositCents: d.deposit ?? 0, allergens: d.allergens ?? [], additives: d.additives ?? [], tags: d.tags ?? [],
      optionGroups: d.groups ?? [], available: !d.soldOut,
    })));
  }
  await db.insert(tables).values(Array.from({ length: 6 }, (_, i) => ({ restaurantId, name: String(i + 1), code: `demo-${slug}-${i + 1}` })));
}
