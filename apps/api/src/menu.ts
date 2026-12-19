import type { MenuCategory, MenuItem } from '@trishul/shared';
import { asc } from 'drizzle-orm';
import type { Tx } from './db/client.ts';
import { categories, items } from './db/schema.ts';

export const photoUrl = (id: string | null) => id && `/api/photos/${id}`;

export function toMenuItem(row: typeof items.$inferSelect): MenuItem {
  const { restaurantId: _r, createdAt: _c, position: _p, photoId, ...item } = row;
  return { ...item, photoUrl: photoUrl(photoId) };
}

/** The whole menu in its display order. */
export async function loadMenu(tx: Tx): Promise<MenuCategory[]> {
  const groups = await tx.select().from(categories).orderBy(asc(categories.position), asc(categories.createdAt));
  const rows = await tx.select().from(items).orderBy(asc(items.position), asc(items.createdAt));
  return groups.map(({ id, name, visible }) => ({ id, name, visible, items: rows.filter((i) => i.categoryId === id).map(toMenuItem) }));
}
