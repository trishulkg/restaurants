import {
  canMove, chosenOptions, lineTotal, unitPrice,
  type MessageEvent, type Order, type OrderStatus, type PaymentMethod, type StaffOrder,
} from '@trishul/shared';
import { formatPhone, type OrderLineInput } from '@trishul/shared/server';
import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Restaurant } from './app.ts';
import type { Tx } from './db/client.ts';
import { categories, customers, items, orderEvents, orderItems, orders, payments, refunds, restaurants } from './db/schema.ts';
import { ApiError } from './http.ts';
import { queueMessage } from './messages.ts';

export type OrderRow = typeof orders.$inferSelect;

interface NewOrder {
  key: string;
  lines: OrderLineInput[];
  note: string;
  totalCents: number;
  guestName: string;
  type: 'pickup' | 'dine_in';
  tableName: string | null;
  paymentChoice: 'counter' | 'online';
  customerId: string | null;
  staffId: string | null;
}

/** Prices an order from the menu and stores it. Sending the same key again returns the first order. */
export async function placeOrder(tx: Tx, restaurant: Restaurant, input: NewOrder): Promise<OrderRow> {
  const restaurantId = restaurant.id;
  // Takes the restaurant's row lock, so numbers have no gaps and a repeated key waits for the first.
  const [counter] = await tx.update(restaurants).set({ lastOrderNumber: sql`${restaurants.lastOrderNumber} + 1` })
    .where(eq(restaurants.id, restaurantId)).returning({ number: restaurants.lastOrderNumber });
  const [existing] = await tx.select().from(orders).where(eq(orders.idempotencyKey, input.key));
  if (existing) {
    if (existing.customerId !== input.customerId) throw new ApiError(409, 'order_changed');
    await tx.update(restaurants).set({ lastOrderNumber: counter!.number - 1 }).where(eq(restaurants.id, restaurantId));
    return existing;
  }

  const menu = await tx.select({ item: items, visible: categories.visible }).from(items)
    .innerJoin(categories, eq(categories.id, items.categoryId))
    .where(inArray(items.id, input.lines.map((l) => l.itemId)));
  const lines = input.lines.map((line) => {
    const found = menu.find((m) => m.item.id === line.itemId);
    if (!found?.visible || !found.item.available) throw new ApiError(409, 'item_unavailable');
    const options = chosenOptions(found.item, line.optionIds);
    if (!options) throw new ApiError(409, 'item_unavailable');
    const { item } = found;
    return {
      itemId: item.id, name: item.name, options, quantity: line.quantity, note: line.note,
      unitPriceCents: unitPrice(item, options), depositCents: item.depositCents, vatRate: item.vatRate,
    };
  });
  const totalCents = lines.reduce((sum, l) => sum + lineTotal(l), 0);
  if (totalCents !== input.totalCents) throw new ApiError(409, 'prices_changed');

  // Nothing to pay means nothing to wait for.
  const status = input.paymentChoice === 'online' && totalCents > 0 ? 'awaiting_payment' : 'placed';
  const [order] = await tx.insert(orders).values({
    restaurantId, number: counter!.number, idempotencyKey: input.key, source: input.staffId ? 'staff' : 'guest',
    customerId: input.customerId, guestName: input.guestName, type: input.type, tableName: input.tableName,
    status, paymentChoice: input.paymentChoice, note: input.note, totalCents,
  }).returning();
  await tx.insert(orderItems).values(lines.map((l, position) => ({ ...l, position, restaurantId, orderId: order!.id })));
  await tx.insert(orderEvents).values({ restaurantId, orderId: order!.id, status, staffId: input.staffId });
  return order!;
}

/** Loads an order and locks it, so two people acting at once take turns. */
export async function lockOrder(tx: Tx, where: SQL | undefined): Promise<OrderRow> {
  const [order] = await tx.select().from(orders).where(where).for('update');
  if (!order) throw new ApiError(404, 'not_found');
  return order;
}

const MESSAGE_FOR: Partial<Record<OrderStatus, MessageEvent>> = { accepted: 'accepted', ready: 'ready', rejected: 'rejected', cancelled: 'cancelled' };

/** Moves an order on. Ending a paid order early refunds what is left. */
export async function moveOrder(
  tx: Tx, restaurant: Restaurant, order: OrderRow, status: OrderStatus,
  by: { staffId: string | null; reason?: string; minutes?: number | undefined },
): Promise<OrderRow> {
  if (!canMove(order.status, status)) throw new ApiError(409, 'order_changed');
  if (status === 'completed' && order.paidCents < order.totalCents) throw new ApiError(409, 'payment_required');
  const [moved] = await tx.update(orders).set({
    status,
    ...(status === 'accepted' && { readyAt: new Date(Date.now() + (by.minutes ?? restaurant.prepMinutes) * 60_000) }),
    ...((status === 'rejected' || status === 'cancelled') && { reason: by.reason || null }),
  }).where(eq(orders.id, order.id)).returning();
  await tx.insert(orderEvents).values({ restaurantId: restaurant.id, orderId: order.id, status, staffId: by.staffId });
  // A guest who cancels does not need to be told.
  const event = MESSAGE_FOR[status];
  if (event && by.staffId) await queueMessage(tx, restaurant, moved!, event);
  const left = moved!.paidCents - moved!.refundedCents;
  if ((status === 'rejected' || status === 'cancelled') && left > 0) {
    return refundOrder(tx, restaurant, moved!, left, by.reason || status, by.staffId);
  }
  return moved!;
}

export async function payOrder(tx: Tx, order: OrderRow, method: PaymentMethod, staffId: string | null): Promise<OrderRow> {
  const amountCents = order.totalCents - order.paidCents;
  if (amountCents <= 0 || order.status === 'rejected' || order.status === 'cancelled') throw new ApiError(409, 'order_changed');
  await tx.insert(payments).values({ restaurantId: order.restaurantId, orderId: order.id, method, amountCents, staffId });
  const [paid] = await tx.update(orders).set({ paidCents: order.totalCents }).where(eq(orders.id, order.id)).returning();
  return paid!;
}

export async function refundOrder(tx: Tx, restaurant: Restaurant, order: OrderRow, amountCents: number, reason: string, staffId: string | null): Promise<OrderRow> {
  if (amountCents > order.paidCents - order.refundedCents) throw new ApiError(400, 'invalid_amount');
  // An order is paid in one go, so there is one payment to send money back to.
  const [payment] = await tx.select().from(payments).where(eq(payments.orderId, order.id));
  await tx.insert(refunds).values({ restaurantId: restaurant.id, orderId: order.id, method: payment!.method, amountCents, reason, staffId });
  const [updated] = await tx.update(orders).set({ refundedCents: order.refundedCents + amountCents }).where(eq(orders.id, order.id)).returning();
  await queueMessage(tx, restaurant, updated!, 'refunded', amountCents);
  return updated!;
}

/** Orders with their lines and history, newest first. */
export async function loadOrders(tx: Tx, where: SQL | undefined, limit = 100): Promise<StaffOrder[]> {
  const rows = await tx.select({ order: orders, phone: customers.phone }).from(orders)
    .leftJoin(customers, eq(customers.id, orders.customerId))
    .where(where).orderBy(desc(orders.createdAt)).limit(limit);
  if (!rows.length) return [];
  const ids = rows.map((r) => r.order.id);
  const lines = await tx.select().from(orderItems).where(inArray(orderItems.orderId, ids)).orderBy(asc(orderItems.position));
  const events = await tx.select().from(orderEvents).where(inArray(orderEvents.orderId, ids)).orderBy(asc(orderEvents.createdAt));
  const paid = await tx.select().from(payments).where(inArray(payments.orderId, ids)).orderBy(asc(payments.createdAt));
  const refunded = await tx.select().from(refunds).where(inArray(refunds.orderId, ids)).orderBy(asc(refunds.createdAt));
  const of = <T extends { orderId: string }>(list: T[], id: string) => list.filter((x) => x.orderId === id);

  return rows.map(({ order, phone }) => ({
    id: order.id, number: order.number, status: order.status, type: order.type, source: order.source,
    tableName: order.tableName, guestName: order.guestName, note: order.note, paymentChoice: order.paymentChoice,
    totalCents: order.totalCents, paidCents: order.paidCents, refundedCents: order.refundedCents, reason: order.reason,
    readyAt: order.readyAt?.toISOString() ?? null, createdAt: order.createdAt.toISOString(), phone: phone && formatPhone(phone),
    lines: of(lines, order.id).map(({ restaurantId: _r, orderId: _o, position: _p, ...line }) => line),
    events: of(events, order.id).map((e) => ({ status: e.status, at: e.createdAt.toISOString() })),
    payments: of(paid, order.id).map((p) => ({ id: p.id, method: p.method, amountCents: p.amountCents, at: p.createdAt.toISOString() })),
    refunds: of(refunded, order.id).map((r) => ({ id: r.id, amountCents: r.amountCents, reason: r.reason, at: r.createdAt.toISOString() })),
  }));
}

/** What a guest may see of their own order: no staff-side fields. */
export function forGuest({ phone: _phone, source: _source, payments: _payments, refunds: _refunds, ...order }: StaffOrder): Order {
  return order;
}

export async function loadOrder(tx: Tx, id: string): Promise<StaffOrder> {
  const [order] = await loadOrders(tx, and(eq(orders.id, id)), 1);
  if (!order) throw new ApiError(404, 'not_found');
  return order;
}
