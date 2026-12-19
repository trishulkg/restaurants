import { isHexColor } from '@trishul/shared';
import { hashPassword } from './crypto.ts';
import type { Db } from './db/client.ts';
import { auditLogs, domains, restaurants, staff } from './db/schema.ts';

export interface NewRestaurant {
  restaurant: Omit<typeof restaurants.$inferInsert, 'id' | 'status' | 'createdAt'>;
  hostnames: string[];
  staff: { name: string; email: string; role: 'owner' | 'manager' | 'cashier' | 'kitchen'; password: string }[];
}

/** Creates a restaurant with its hostnames and staff. Needs the owner connection. */
export async function createRestaurant(db: Db, input: NewRestaurant) {
  if (!isHexColor(input.restaurant.brandColor)) throw new Error('brandColor must look like #1a2b3c');
  const people = await Promise.all(input.staff.map(async ({ password, email, ...person }) => ({
    ...person, email: email.toLowerCase(), passwordHash: await hashPassword(password),
  })));
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(restaurants).values(input.restaurant).returning();
    const restaurantId = row!.id;
    await tx.insert(domains).values(input.hostnames.map((h) => ({ hostname: h.toLowerCase(), restaurantId })));
    await tx.insert(staff).values(people.map((p) => ({ ...p, restaurantId })));
    await tx.insert(auditLogs).values({ restaurantId, action: 'restaurant.created' });
    return row!;
  });
}
