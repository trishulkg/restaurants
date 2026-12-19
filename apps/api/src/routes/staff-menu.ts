import type { MenuCategory } from '@trishul/shared';
import { availabilityBody, categoryBody, idParams, itemBody, sortBody, tableBody } from '@trishul/shared/server';
import { asc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { audit } from '../audit.ts';
import { newSessionToken } from '../crypto.ts';
import { withTenant, type Db } from '../db/client.ts';
import { categories, items, photos, tables } from '../db/schema.ts';
import { ApiError, parse } from '../http.ts';
import type { Live } from '../live.ts';
import { loadMenu, photoUrl } from '../menu.ts';
import { requireStaff } from '../session.ts';

/** Goes by content, not by what the upload claims to be. */
function photoType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Categories, items, photos and tables. */
export const staffMenuRoutes = ({ db, live }: { db: Db; live: Live }) => async (app: FastifyInstance) => {
  app.addContentTypeParser(/^image\//, { parseAs: 'buffer', bodyLimit: 3_000_000 }, (_request, body, done) => done(null, body));

  app.get('/menu', async (request): Promise<MenuCategory[]> => {
    await requireStaff(db, request);
    return withTenant(db, request.restaurant.id, loadMenu);
  });

  app.post('/categories', async (request) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const body = parse(categoryBody, request.body);
    const restaurantId = request.restaurant.id;
    const id = await withTenant(db, restaurantId, async (tx) => {
      const [row] = await tx.insert(categories).values({ ...body, restaurantId, position: sql`(select coalesce(max(position), 0) + 1 from categories)` }).returning();
      await audit(tx, member, restaurantId, 'category.created', { name: body.name.de });
      return row!.id;
    });
    live.tell(restaurantId, 'menu');
    return { id };
  });

  app.post('/categories/:id', async (request) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const { id } = parse(idParams, request.params);
    const body = parse(categoryBody, request.body);
    await withTenant(db, request.restaurant.id, async (tx) => {
      const changed = await tx.update(categories).set(body).where(eq(categories.id, id)).returning();
      if (!changed.length) throw new ApiError(404, 'not_found');
      await audit(tx, member, request.restaurant.id, 'category.changed', { name: body.name.de });
    });
    live.tell(request.restaurant.id, 'menu');
    return { id };
  });

  app.post('/categories/:id/delete', async (request, reply) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const { id } = parse(idParams, request.params);
    await withTenant(db, request.restaurant.id, async (tx) => {
      const [row] = await tx.select().from(categories).where(eq(categories.id, id)).for('update');
      if (!row) throw new ApiError(404, 'not_found');
      if ((await tx.select({ id: items.id }).from(items).where(eq(items.categoryId, id)).limit(1)).length) throw new ApiError(409, 'category_not_empty');
      await tx.delete(categories).where(eq(categories.id, id));
      await audit(tx, member, request.restaurant.id, 'category.deleted', { name: row.name.de });
    });
    live.tell(request.restaurant.id, 'menu');
    return reply.status(204).send();
  });

  for (const [path, table] of [['categories', categories], ['items', items]] as const) {
    app.post(`/${path}/sort`, async (request, reply) => {
      await requireStaff(db, request, 'menu.edit');
      const { ids } = parse(sortBody, request.body);
      await withTenant(db, request.restaurant.id, async (tx) => {
        for (const [position, id] of ids.entries()) await tx.update(table).set({ position }).where(eq(table.id, id));
      });
      live.tell(request.restaurant.id, 'menu');
      return reply.status(204).send();
    });
  }

  app.post('/items', async (request) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const body = parse(itemBody, request.body);
    const restaurantId = request.restaurant.id;
    const id = await withTenant(db, restaurantId, async (tx) => {
      const [row] = await tx.insert(items).values({ ...body, restaurantId, position: sql`(select coalesce(max(position), 0) + 1 from items)` }).returning();
      await audit(tx, member, restaurantId, 'item.created', { name: body.name.de, priceCents: body.priceCents });
      return row!.id;
    });
    live.tell(restaurantId, 'menu');
    return { id };
  });

  app.post('/items/:id', async (request) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const { id } = parse(idParams, request.params);
    const body = parse(itemBody, request.body);
    await withTenant(db, request.restaurant.id, async (tx) => {
      const [before] = await tx.select().from(items).where(eq(items.id, id)).for('update');
      if (!before) throw new ApiError(404, 'not_found');
      await tx.update(items).set(body).where(eq(items.id, id));
      await audit(tx, member, request.restaurant.id, before.priceCents === body.priceCents ? 'item.changed' : 'item.price_changed', {
        name: body.name.de, ...(before.priceCents !== body.priceCents && { fromCents: before.priceCents, toCents: body.priceCents }),
      });
    });
    live.tell(request.restaurant.id, 'menu');
    return { id };
  });

  app.post('/items/:id/availability', async (request) => {
    await requireStaff(db, request, 'menu.availability');
    const { id } = parse(idParams, request.params);
    const { available } = parse(availabilityBody, request.body);
    const changed = await withTenant(db, request.restaurant.id, (tx) => tx.update(items).set({ available }).where(eq(items.id, id)).returning({ id: items.id }));
    if (!changed.length) throw new ApiError(404, 'not_found');
    live.tell(request.restaurant.id, 'menu');
    return { id };
  });

  app.post('/items/:id/delete', async (request, reply) => {
    const member = await requireStaff(db, request, 'menu.edit');
    const { id } = parse(idParams, request.params);
    await withTenant(db, request.restaurant.id, async (tx) => {
      const [row] = await tx.delete(items).where(eq(items.id, id)).returning();
      if (!row) throw new ApiError(404, 'not_found');
      await audit(tx, member, request.restaurant.id, 'item.deleted', { name: row.name.de });
    });
    live.tell(request.restaurant.id, 'menu');
    return reply.status(204).send();
  });

  app.post('/photos', async (request) => {
    await requireStaff(db, request, 'menu.edit');
    const mime = Buffer.isBuffer(request.body) ? photoType(request.body) : null;
    if (!mime) throw new ApiError(400, 'invalid_photo');
    const restaurantId = request.restaurant.id;
    const [row] = await withTenant(db, restaurantId, (tx) => tx.insert(photos).values({ restaurantId, mime, data: request.body as Buffer }).returning({ id: photos.id }));
    return { id: row!.id, url: photoUrl(row!.id) };
  });

  app.get('/tables', async (request) => {
    await requireStaff(db, request);
    return withTenant(db, request.restaurant.id, (tx) => tx.select({ id: tables.id, name: tables.name, code: tables.code }).from(tables).orderBy(asc(tables.createdAt)));
  });
  app.post('/tables', async (request) => {
    await requireStaff(db, request, 'tables.edit');
    const { name } = parse(tableBody, request.body);
    const restaurantId = request.restaurant.id;
    const [row] = await withTenant(db, restaurantId, (tx) => tx.insert(tables).values({ restaurantId, name, code: newSessionToken().slice(0, 16) }).returning());
    return { id: row!.id };
  });
  app.post('/tables/:id', async (request) => {
    await requireStaff(db, request, 'tables.edit');
    const { id } = parse(idParams, request.params);
    const { name } = parse(tableBody, request.body);
    const changed = await withTenant(db, request.restaurant.id, (tx) => tx.update(tables).set({ name }).where(eq(tables.id, id)).returning());
    if (!changed.length) throw new ApiError(404, 'not_found');
    return { id };
  });
  app.post('/tables/:id/delete', async (request, reply) => {
    await requireStaff(db, request, 'tables.edit');
    const { id } = parse(idParams, request.params);
    await withTenant(db, request.restaurant.id, (tx) => tx.delete(tables).where(eq(tables.id, id)));
    return reply.status(204).send();
  });
};
