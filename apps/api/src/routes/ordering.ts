import { isOpen, type Menu, type Order } from '@trishul/shared';
import { codeParams, demoPayBody, guestOrderBody, idParams } from '@trishul/shared/server';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { withTenant, type Db } from '../db/client.ts';
import { customers, orders, photos, tables } from '../db/schema.ts';
import type { Env } from '../env.ts';
import { ApiError, parse } from '../http.ts';
import type { Live } from '../live.ts';
import { loadMenu } from '../menu.ts';
import { forGuest, loadOrder, loadOrders, lockOrder, moveOrder, payOrder, placeOrder } from '../orders.ts';
import { findCustomer, requireCustomer } from '../session.ts';

interface Deps { env: Env; db: Db; live: Live; orderLimit: number }

/** What guests can do: read the menu, order, pay and follow their own orders. */
export const orderingRoutes = ({ env, db, live, orderLimit }: Deps) => async (app: FastifyInstance) => {
  app.get('/menu', async (request): Promise<Menu> => {
    const { id, hours, timezone, orderingPaused } = request.restaurant;
    const menu = await withTenant(db, id, loadMenu);
    return {
      categories: menu.filter((c) => c.visible && c.items.length),
      ordering: { open: isOpen(hours, timezone), paused: orderingPaused, onlinePayment: env.PAYMENT_MODE === 'demo' },
    };
  });

  app.get('/tables/:code', async (request) => {
    const { code } = parse(codeParams, request.params);
    const [table] = await withTenant(db, request.restaurant.id, (tx) => tx.select({ name: tables.name }).from(tables).where(eq(tables.code, code)));
    if (!table) throw new ApiError(404, 'table_not_found');
    return table;
  });

  app.get('/photos/:id', async (request, reply) => {
    const { id } = parse(idParams, request.params);
    const [photo] = await withTenant(db, request.restaurant.id, (tx) => tx.select().from(photos).where(eq(photos.id, id)));
    if (!photo) throw new ApiError(404, 'not_found');
    return reply.type(photo.mime).header('cache-control', 'public, max-age=31536000, immutable').header('x-content-type-options', 'nosniff').send(photo.data);
  });

  app.get('/guest/events', async (request, reply) => {
    const customer = await findCustomer(db, request);
    return live.open({ restaurantId: request.restaurant.id, customerId: customer?.id ?? null, staff: false, reply });
  });

  app.post('/guest/orders', { config: { rateLimit: { max: orderLimit, timeWindow: '1 minute' } } }, async (request): Promise<Order> => {
    const { restaurant } = request;
    const customer = await requireCustomer(db, request);
    const body = parse(guestOrderBody, request.body);
    if (body.payment === 'online' && env.PAYMENT_MODE === 'off') throw new ApiError(400, 'invalid_request');

    const order = await withTenant(db, restaurant.id, async (tx) => {
      // A repeat of an order that already went through must succeed even if we closed since.
      const [repeat] = await tx.select({ id: orders.id }).from(orders).where(eq(orders.idempotencyKey, body.key));
      if (!repeat && (restaurant.orderingPaused || !isOpen(restaurant.hours, restaurant.timezone))) throw new ApiError(409, 'closed');
      let tableName: string | null = null;
      if (body.type === 'dine_in') {
        const [table] = !body.tableCode ? [] : await tx.select().from(tables).where(eq(tables.code, body.tableCode));
        if (!table) throw new ApiError(400, 'table_not_found');
        tableName = table.name;
      }
      await tx.update(customers).set({ name: body.name }).where(eq(customers.id, customer.id));
      const row = await placeOrder(tx, restaurant, {
        ...body, guestName: body.name, tableName, paymentChoice: body.payment, customerId: customer.id, staffId: null,
      });
      return loadOrder(tx, row.id);
    });
    live.tell(restaurant.id, 'orders', customer.id);
    return forGuest(order);
  });

  app.get('/guest/orders', async (request): Promise<Order[]> => {
    const customer = await requireCustomer(db, request);
    const list = await withTenant(db, request.restaurant.id, (tx) => loadOrders(tx, eq(orders.customerId, customer.id), 50));
    return list.map(forGuest);
  });

  app.get('/guest/orders/:id', async (request): Promise<Order> => {
    const customer = await requireCustomer(db, request);
    const { id } = parse(idParams, request.params);
    const [order] = await withTenant(db, request.restaurant.id, (tx) => loadOrders(tx, and(eq(orders.id, id), eq(orders.customerId, customer.id)), 1));
    if (!order) throw new ApiError(404, 'not_found');
    return forGuest(order);
  });

  app.post('/guest/orders/:id/cancel', async (request): Promise<Order> => {
    const { restaurant } = request;
    const customer = await requireCustomer(db, request);
    const { id } = parse(idParams, request.params);
    const order = await withTenant(db, restaurant.id, async (tx) => {
      const row = await lockOrder(tx, and(eq(orders.id, id), eq(orders.customerId, customer.id)));
      // Once staff accepted it, only they can cancel.
      if (row.status !== 'placed' && row.status !== 'awaiting_payment') throw new ApiError(409, 'order_changed');
      await moveOrder(tx, restaurant, row, 'cancelled', { staffId: null });
      return loadOrder(tx, id);
    });
    live.tell(restaurant.id, 'orders', customer.id);
    return forGuest(order);
  });

  // Stands in for a payment provider's confirmation. A real one calls a signed webhook instead.
  if (env.PAYMENT_MODE === 'demo') {
    app.post('/guest/orders/:id/demo-pay', async (request): Promise<Order> => {
      const { restaurant } = request;
      const customer = await requireCustomer(db, request);
      const { id } = parse(idParams, request.params);
      const { succeed } = parse(demoPayBody, request.body);
      const order = await withTenant(db, restaurant.id, async (tx) => {
        const row = await lockOrder(tx, and(eq(orders.id, id), eq(orders.customerId, customer.id)));
        if (row.status !== 'awaiting_payment') throw new ApiError(409, 'order_changed');
        if (!succeed) throw new ApiError(402, 'payment_failed');
        await moveOrder(tx, restaurant, await payOrder(tx, row, 'online', null), 'placed', { staffId: null });
        return loadOrder(tx, id);
      });
      live.tell(restaurant.id, 'orders', customer.id);
      return forGuest(order);
    });
  }
};
