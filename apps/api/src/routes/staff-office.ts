import { vatParts, type AuditEntry, type CustomerSummary, type Report, type SentMessage, type StaffAccount } from '@trishul/shared';
import { formatPhone, idParams, pauseBody, rangeQuery, settingsBody, staffCreateBody, staffUpdateBody, templateBody } from '@trishul/shared/server';
import { and, asc, count, desc, eq, inArray, max, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { audit } from '../audit.ts';
import { hashPassword } from '../crypto.ts';
import { withTenant, type Db, type Tx } from '../db/client.ts';
import { auditLogs, customers, messages, messageTemplates, orderItems, orders, payments, refunds, restaurants, staff, staffSessions } from '../db/schema.ts';
import { ApiError, parse } from '../http.ts';
import type { Live } from '../live.ts';
import { loadTemplates } from '../messages.ts';
import { requireStaff } from '../session.ts';

/** Settings, staff accounts, customers, messages, reports and the audit log. */
export const staffOfficeRoutes = ({ db, live }: { db: Db; live: Live }) => async (app: FastifyInstance) => {
  app.get('/settings', async (request) => {
    await requireStaff(db, request);
    const { hours, prepMinutes, orderingPaused } = request.restaurant;
    return { hours, prepMinutes, orderingPaused };
  });

  app.post('/settings', async (request, reply) => {
    const member = await requireStaff(db, request, 'settings.edit');
    const body = parse(settingsBody, request.body);
    const { id } = request.restaurant;
    await withTenant(db, id, async (tx) => {
      await tx.update(restaurants).set(body).where(eq(restaurants.id, id));
      await audit(tx, member, id, 'settings.changed');
    });
    live.tell(id, 'menu');
    return reply.status(204).send();
  });

  app.post('/settings/pause', async (request, reply) => {
    const member = await requireStaff(db, request, 'orders.manage');
    const { paused } = parse(pauseBody, request.body);
    const { id } = request.restaurant;
    await withTenant(db, id, async (tx) => {
      await tx.update(restaurants).set({ orderingPaused: paused }).where(eq(restaurants.id, id));
      await audit(tx, member, id, paused ? 'ordering.paused' : 'ordering.resumed');
    });
    live.tell(id, 'menu');
    return reply.status(204).send();
  });

  app.get('/staff', async (request): Promise<StaffAccount[]> => {
    await requireStaff(db, request, 'staff.edit');
    return withTenant(db, request.restaurant.id, (tx) => tx
      .select({ id: staff.id, name: staff.name, email: staff.email, role: staff.role, active: staff.active }).from(staff).orderBy(asc(staff.createdAt)));
  });

  app.post('/staff', async (request) => {
    const member = await requireStaff(db, request, 'staff.edit');
    const { password, ...person } = parse(staffCreateBody, request.body);
    const passwordHash = await hashPassword(password);
    const restaurantId = request.restaurant.id;
    return withTenant(db, restaurantId, async (tx) => {
      const [row] = await tx.insert(staff).values({ ...person, passwordHash, restaurantId }).onConflictDoNothing().returning({ id: staff.id });
      if (!row) throw new ApiError(409, 'email_taken');
      await audit(tx, member, restaurantId, 'staff.created', { name: person.name, role: person.role });
      return row;
    });
  });

  app.post('/staff/:id', async (request) => {
    const member = await requireStaff(db, request, 'staff.edit');
    const { id } = parse(idParams, request.params);
    const { password, ...person } = parse(staffUpdateBody, request.body);
    // Nobody can demote or lock out themselves, so there is always an owner left.
    if (id === member.id && (person.role !== member.role || !person.active)) throw new ApiError(403, 'forbidden');
    const passwordHash = password && await hashPassword(password);
    await withTenant(db, request.restaurant.id, async (tx) => {
      const [row] = await tx.update(staff).set({ ...person, ...(passwordHash && { passwordHash }) }).where(eq(staff.id, id)).returning();
      if (!row) throw new ApiError(404, 'not_found');
      // A new password or a blocked account ends open sessions.
      if ((passwordHash && id !== member.id) || !person.active) await tx.delete(staffSessions).where(eq(staffSessions.staffId, id));
      await audit(tx, member, request.restaurant.id, 'staff.changed', { name: row.name, role: row.role, active: row.active, passwordReset: !!passwordHash });
    });
    return { id };
  });

  app.get('/customers', async (request): Promise<CustomerSummary[]> => {
    await requireStaff(db, request, 'customers.view');
    const rows = await withTenant(db, request.restaurant.id, (tx) => tx
      .select({
        id: customers.id, phone: customers.phone, name: customers.name, orders: count(orders.id),
        spentCents: sql<number>`coalesce(sum(${orders.paidCents} - ${orders.refundedCents}), 0)::int`, lastOrderAt: max(orders.createdAt),
      })
      .from(customers).leftJoin(orders, and(eq(orders.customerId, customers.id), sql`${orders.status} <> 'awaiting_payment'`))
      .groupBy(customers.id).orderBy(sql`max(${orders.createdAt}) desc nulls last`).limit(500));
    return rows.map((r) => ({ ...r, phone: formatPhone(r.phone), lastOrderAt: r.lastOrderAt?.toISOString() ?? null }));
  });

  app.get('/messages', async (request) => {
    await requireStaff(db, request, 'messages.edit');
    return withTenant(db, request.restaurant.id, async (tx) => {
      const log = await tx.select({ m: messages, number: orders.number }).from(messages).innerJoin(orders, eq(orders.id, messages.orderId)).orderBy(desc(messages.createdAt)).limit(100);
      return {
        templates: await loadTemplates(tx),
        log: log.map(({ m, number }): SentMessage => ({ id: m.id, event: m.event, orderNumber: number, phone: m.phone, body: m.body, status: m.status, at: m.createdAt.toISOString() })),
      };
    });
  });

  app.post('/messages/template', async (request, reply) => {
    const member = await requireStaff(db, request, 'messages.edit');
    const { event, locale, body } = parse(templateBody, request.body);
    const restaurantId = request.restaurant.id;
    await withTenant(db, restaurantId, async (tx) => {
      // Saving an empty text brings the default back.
      if (body) {
        await tx.insert(messageTemplates).values({ restaurantId, event, locale, body })
          .onConflictDoUpdate({ target: [messageTemplates.restaurantId, messageTemplates.event, messageTemplates.locale], set: { body } });
      } else await tx.delete(messageTemplates).where(and(eq(messageTemplates.event, event), eq(messageTemplates.locale, locale)));
      await audit(tx, member, restaurantId, 'message.changed', { event, locale });
    });
    return reply.status(204).send();
  });

  app.get('/audit', async (request): Promise<AuditEntry[]> => {
    await requireStaff(db, request, 'staff.edit');
    const rows = await withTenant(db, request.restaurant.id, (tx) => tx.select({ log: auditLogs, staffName: staff.name }).from(auditLogs)
      .leftJoin(staff, eq(staff.id, auditLogs.staffId)).orderBy(desc(auditLogs.createdAt)).limit(200));
    return rows.map(({ log, staffName }) => ({ id: log.id, action: log.action, staffName, details: log.details as Record<string, unknown>, at: log.createdAt.toISOString() }));
  });

  app.get('/reports', async (request): Promise<Report> => {
    await requireStaff(db, request, 'reports.view');
    const range = parse(rangeQuery, request.query);
    return withTenant(db, request.restaurant.id, (tx) => buildReport(tx, request.restaurant.timezone, range));
  });

  app.get('/reports/orders.csv', async (request, reply) => {
    await requireStaff(db, request, 'reports.view');
    const { from, to } = parse(rangeQuery, request.query);
    const { id, timezone } = request.restaurant;
    const rows = await withTenant(db, id, (tx) => tx.select().from(orders)
      .where(and(sql`${orders.status} <> 'awaiting_payment'`, sql`(${orders.createdAt} at time zone ${timezone})::date between ${from} and ${to}`)).orderBy(asc(orders.number)));
    // Excel in Germany expects semicolons, decimal commas and a byte order mark.
    const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');
    const cell = (value: unknown) => {
      const raw = String(value ?? '');
      // A leading = + - @ would run as a formula in a spreadsheet.
      return `"${(/^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw).replaceAll('"', '""')}"`;
    };
    const lines = [
      ['number', 'created', 'status', 'type', 'table', 'guest', 'total', 'paid', 'refunded'],
      ...rows.map((o) => [o.number, o.createdAt.toLocaleString('sv-SE', { timeZone: timezone }), o.status, o.type, o.tableName, o.guestName, money(o.totalCents), money(o.paidCents), money(o.refundedCents)]),
    ];
    return reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="orders-${from}-${to}.csv"`)
      .send(`\uFEFF${lines.map((l) => l.map(cell).join(';')).join('\r\n')}\r\n`);
  });
};

/** Counts money on the day it moved, in the restaurant's timezone. */
async function buildReport(tx: Tx, timezone: string, { from, to }: { from: string; to: string }): Promise<Report> {
  const paidDay = sql<string>`to_char(${payments.createdAt} at time zone ${timezone}, 'YYYY-MM-DD')`;
  const refundDay = sql<string>`to_char(${refunds.createdAt} at time zone ${timezone}, 'YYYY-MM-DD')`;
  const paid = await tx.select({ orderId: payments.orderId, method: payments.method, amount: payments.amountCents, day: paidDay }).from(payments).where(sql`${paidDay} between ${from} and ${to}`);
  const back = await tx.select({ method: refunds.method, amount: refunds.amountCents }).from(refunds).where(sql`${refundDay} between ${from} and ${to}`);
  const ids = [...new Set(paid.map((p) => p.orderId))];
  const lines = ids.length ? await tx.select().from(orderItems).where(inArray(orderItems.orderId, ids)) : [];
  const sum = (list: { amount: number }[]) => list.reduce((total, x) => total + x.amount, 0);

  const days = new Map<string, { grossCents: number; orders: number }>();
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`) && days.size < 400; d = new Date(d.getTime() + 86_400_000)) days.set(d.toISOString().slice(0, 10), { grossCents: 0, orders: 0 });
  for (const p of paid) {
    const entry = days.get(p.day);
    if (entry) { entry.grossCents += p.amount; entry.orders += 1; }
  }
  const sold = new Map<string, Report['topItems'][number]>();
  for (const l of lines) {
    const entry = sold.get(l.itemId) ?? { name: l.name, quantity: 0, grossCents: 0 };
    entry.quantity += l.quantity;
    entry.grossCents += l.unitPriceCents * l.quantity;
    sold.set(l.itemId, entry);
  }
  return {
    orders: ids.length, grossCents: sum(paid), refundedCents: sum(back),
    byMethod: (['cash', 'card', 'online'] as const).map((method) => ({
      method, paidCents: sum(paid.filter((p) => p.method === method)), refundedCents: sum(back.filter((r) => r.method === method)),
    })),
    byDay: [...days].map(([day, v]) => ({ day, ...v })),
    vat: vatParts(lines),
    topItems: [...sold.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10),
  };
}
