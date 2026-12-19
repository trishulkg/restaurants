// Creates two fictional demo restaurants. Safe to run again: existing ones are kept.
import { eq } from 'drizzle-orm';
import { categories, restaurants } from '../src/db/schema.ts';
import { connect } from '../src/db/client.ts';
import { createRestaurant, type NewRestaurant } from '../src/restaurants.ts';
import { seedMenu } from './seed-menu.ts';

const url = process.env.DATABASE_ADMIN_URL!;
if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('The demo data has a published password, so it is only for a local database.');
}
const password = 'demo-password';

const demos: NewRestaurant[] = [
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

const { db, pool } = connect(url);
// Demo restaurants never close, so they can be tried at any hour.
const allDay = Array.from({ length: 7 }, () => [{ from: '00:00', to: '00:00' }]);
const legal = (r: NewRestaurant['restaurant']) => ({
  hours: allDay,
  imprint: `${r.name} (Beispielbetrieb)\n${r.street}\n${r.postalCode} ${r.city}\n\nDieses Restaurant ist erfunden. Es dient nur zum Testen.`,
});
const existing = new Set((await db.query.restaurants.findMany()).map((r) => r.slug));
for (const demo of demos) {
  if (!existing.has(demo.restaurant.slug)) {
    await createRestaurant(db, demo);
    console.log(`Created ${demo.restaurant.name}: ${demo.staff.map((s) => s.email).join(', ')} / ${password}`);
  }
  const [row] = await db.select().from(restaurants).where(eq(restaurants.slug, demo.restaurant.slug));
  if ((await db.select().from(categories).where(eq(categories.restaurantId, row!.id)).limit(1)).length) continue;
  await db.update(restaurants).set(legal(demo.restaurant)).where(eq(restaurants.id, row!.id));
  await seedMenu(db, row!.id, demo.restaurant.slug);
  console.log(`Added the demo menu of ${demo.restaurant.name}.`);
}
await pool.end();
