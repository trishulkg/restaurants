// Platform admin, until it has a screen:
//   npm run restaurant -w @trishul/api -- create --slug … --name … --hostname … --street … --postal-code … --city … --color '#0b5d3b' --owner-name … --owner-email …
//   npm run restaurant -w @trishul/api -- suspend|activate --slug …
import { eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { connect } from '../src/db/client.ts';
import { restaurants } from '../src/db/schema.ts';
import { createRestaurant } from '../src/restaurants.ts';

const fields = ['slug', 'name', 'hostname', 'street', 'postal-code', 'city', 'color', 'owner-name', 'owner-email'] as const;
const { positionals: [command], values } = parseArgs({
  allowPositionals: true,
  options: Object.fromEntries(fields.map((f) => [f, { type: 'string' as const }])),
});
const need = (field: (typeof fields)[number]) => {
  const value = values[field];
  if (typeof value !== 'string' || !value) throw new Error(`Missing --${field}`);
  return value;
};

const { db, pool } = connect(process.env.DATABASE_ADMIN_URL!);
try {
  if (command === 'create') {
    const password = randomBytes(12).toString('base64url');
    const created = await createRestaurant(db, {
      restaurant: { slug: need('slug'), name: need('name'), street: need('street'), postalCode: need('postal-code'), city: need('city'), brandColor: need('color') },
      hostnames: [need('hostname')],
      staff: [{ name: need('owner-name'), email: need('owner-email'), role: 'owner', password }],
    });
    console.log(`Created ${created.name}. Owner login: ${need('owner-email')} / ${password} (shown once)`);
  } else if (command === 'suspend' || command === 'activate') {
    const status = command === 'suspend' ? 'suspended' : 'active';
    const changed = await db.update(restaurants).set({ status }).where(eq(restaurants.slug, need('slug'))).returning();
    if (!changed.length) throw new Error('No restaurant with that slug.');
    console.log(`${changed[0]!.name} is now ${status}.`);
  } else {
    throw new Error('Use: create, suspend or activate');
  }
} finally {
  await pool.end();
}
