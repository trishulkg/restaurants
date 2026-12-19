import { ACTIVE_STATUSES, can, type StaffOrder } from '@trishul/shared';
import { idParams, orderQuery, refundBody, staffOrderBody, statusBody, takePaymentBody } from '@trishul/shared/server';
import { and, eq, ilike, inArray, ne, or } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { audit } from '../audit.ts';
import { withTenant, type Db, type Tx } from '../db/client.ts';
import { customers, orders, tables } from '../db/schema.ts';
import { ApiError, parse } from '../http.ts';
import type { Live } from '../live.ts';
import { loadOrder, loadOrders, lockOrder, moveOrder, payOrder, placeOrder, refundOrder, type OrderRow } from '../orders.ts';
import { requireStaff } from '../session.ts';

/** The live board, order search, payments at the counter and refunds. */
export const staffOrderRoutes = ({ db, live }: { db: Db; live: Live }) => async (app: FastifyInstance) => {
  app.get('/events', async (request, reply) => {
    await requireStaff(db, request);
    return live.open({ restaurantId: request.restaurant.id, customerId: null, staff: true, reply });
  });

  app.get('/orders/active', async (request): Promise<StaffOrder[]> => {
    await requireStaff(db, request, 'orders.progress');
    return withTenant(db, request.restaurant.id, (tx) => loadOrders(tx, inArray(orders.status, [...ACTIVE_STATUSES]), 300));
  });

  app.get('/orders', async (request): Promise<StaffOrder[]> => {
    await requireStaff(db, request, 'orders.manage');
    const { q } = parse(orderQuery, request.query);
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    // People type "0151 234"; numbers are stored as +49151234.
    const digits = q.replace(/\D/g, '').replace(/^0+/, '');
    const match = !q ? undefined : or(
      ilike(orders.guestName, like),
      /^#?\d{1,9}$/.test(q) ? eq(orders.number, Number(q.replace('#', ''))) : undefined,
      digits.length >= 3 ? ilike(customers.phone, `%${digits}%`) : undefined,
    );
    return withTenant(db, request.restaurant.id, (tx) => loadOrders(tx, and(ne(orders.status, 'awaiting_payment'), match)));
  });

  app.get('/orders/:id', async (request): Promise<StaffOrder> => {
    await requireStaff(db, request, 'orders.progress');
    const { id } = parse(idParams, request.params);
    return withTenant(db, request.restaurant.id, (tx) => loadOrder(tx, id));
  });

  app.post('/orders', async (request): Promise<StaffOrder> => {
    const { restaurant } = request;
    const member = await requireStaff(db, request, 'orders.manage');
    const body = parse(staffOrderBody, request.body);
    const order = await withTenant(db, restaurant.id, async (tx) => {
      const [table] = body.type === 'dine_in' && body.tableId ? await tx.select().from(tables).where(eq(tables.id, body.tableId)) : [];
      if (body.type === 'dine_in' && !table) throw new ApiError(400, 'table_not_found');
      const row = await placeOrder(tx, restaurant, {
        ...body, guestName: body.name, tableName: table?.name ?? null, paymentChoice: 'counter', customerId: null, staffId: member.id,
      });
      // Staff took it themselves, so there is nothing left to accept.
      if (row.status === 'placed') await moveOrder(tx, restaurant, row, 'accepted', { staffId: member.id });
      return loadOrder(tx, row.id);
    });
    live.tell(restaurant.id, 'orders');
    return order;
  });

  /** Runs one action on a locked order, then tells everyone who is looking at it. */
  async function act(request: FastifyRequest, fn: (tx: Tx, order: OrderRow) => Promise<unknown>): Promise<StaffOrder> {
    const { id } = parse(idParams, request.params);
    let customerId: string | null = null;
    const result = await withTenant(db, request.restaurant.id, async (tx) => {
      const order = await lockOrder(tx, and(eq(orders.id, id), ne(orders.status, 'awaiting_payment')));
      customerId = order.customerId;
      await fn(tx, order);
      return loadOrder(tx, id);
    });
    live.tell(request.restaurant.id, 'orders', customerId);
    return result;
  }

  app.post('/orders/:id/status', async (request) => {
    const member = await requireStaff(db, request, 'orders.progress');
    const { status, reason, minutes } = parse(statusBody, request.body);
    const ends = status === 'rejected' || status === 'cancelled';
    if (ends && !can(member.role, 'orders.manage')) throw new ApiError(403, 'forbidden');
    if (ends && !reason) throw new ApiError(400, 'invalid_request');
    return act(request, async (tx, order) => {
      // Turning down a new order always gives the money back; later on, that is a refund decision.
      if (status === 'cancelled' && order.paidCents > order.refundedCents && !can(member.role, 'payments.refund')) throw new ApiError(403, 'forbidden');
      await moveOrder(tx, request.restaurant, order, status, { staffId: member.id, reason, minutes });
      if (ends) await audit(tx, member, request.restaurant.id, `order.${status}`, { number: order.number, reason });
    });
  });

  app.post('/orders/:id/payment', async (request) => {
    const member = await requireStaff(db, request, 'payments.take');
    const { method } = parse(takePaymentBody, request.body);
    return act(request, async (tx, order) => {
      await payOrder(tx, order, method, member.id);
      await audit(tx, member, request.restaurant.id, 'payment.taken', { number: order.number, method, amountCents: order.totalCents });
    });
  });

  app.post('/orders/:id/refund', async (request) => {
    const member = await requireStaff(db, request, 'payments.refund');
    const { amountCents, reason } = parse(refundBody, request.body);
    return act(request, async (tx, order) => {
      await refundOrder(tx, request.restaurant, order, amountCents, reason, member.id);
      await audit(tx, member, request.restaurant.id, 'payment.refunded', { number: order.number, amountCents, reason });
    });
  });
};
