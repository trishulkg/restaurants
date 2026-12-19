import { eq } from 'drizzle-orm';
import type { Db } from '../src/db/client.ts';
import { categories, domains, restaurants } from '../src/db/schema.ts';
import { createRestaurant, type NewRestaurant } from '../src/restaurants.ts';
import { seedMenu } from './seed-menu.ts';

const demos = (password: string): NewRestaurant[] => [
  {
    restaurant: { slug: 'lindenhof', name: 'Lindenhof', street: 'Musterstraße 12', postalCode: '10115', city: 'Berlin', brandColor: '#0b5d3b' },
    hostnames: ['lindenhof.localhost'],
    staff: [
      { name: 'Jona Beispiel', email: 'owner@lindenhof.test', role: 'owner', password },
      { name: 'Kim Beispiel', email: 'kitchen@lindenhof.test', role: 'kitchen', password },
    ],
  },
  {
    restaurant: { slug: 'mango-tree', name: 'Mango Tree', street: 'Beispielgasse 3', postalCode: '50667', city: 'Köln', brandColor: '#ffb000', defaultLocale: 'en' },
    hostnames: ['mango-tree.localhost'],
    staff: [{ name: 'Alex Muster', email: 'owner@mango-tree.test', role: 'owner', password }],
  },
];

// Demo restaurants never close, so they can be tried at any hour.
const allDay = Array.from({ length: 7 }, () => [{ from: '00:00', to: '00:00' }]);

/** Creates two fictional restaurants with menus. Safe to run again: existing ones are kept. */
export async function seedDemo(db: Db, password: string, lindenhofHost?: string) {
  for (const demo of demos(password)) {
    const { slug, name, street, postalCode, city } = demo.restaurant;
    let [row] = await db.select().from(restaurants).where(eq(restaurants.slug, slug));
    if (!row) {
      row = await createRestaurant(db, demo);
      console.log(`Created ${name}: ${demo.staff.map((s) => s.email).join(', ')}`);
    }
    if (slug === 'lindenhof' && lindenhofHost) await db.insert(domains).values({ hostname: lindenhofHost.toLowerCase(), restaurantId: row.id }).onConflictDoNothing();
    if ((await db.select().from(categories).where(eq(categories.restaurantId, row.id)).limit(1)).length) continue;
    await db.update(restaurants).set({ hours: allDay, imprint: `${name} (Beispielbetrieb)\n${street}\n${postalCode} ${city}\n\nDieses Restaurant ist erfunden. Es dient nur zum Testen.` }).where(eq(restaurants.id, row.id));
    await seedMenu(db, row.id, slug);
    console.log(`Added the demo menu of ${name}.`);
  }
}
