import { and, eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Menu, MenuItem, Order, StaffOrder, StaffRole } from '@trishul/shared';
import { buildApp } from '../src/app.ts';
import { connect } from '../src/db/client.ts';
import { messages, orders, restaurants } from '../src/db/schema.ts';
import { loadEnv } from '../src/env.ts';
import { createRestaurant } from '../src/restaurants.ts';

const A = 'order-a.test';
const B = 'order-b.test';
const admin = connect(inject('adminUrl'));
const appDb = connect(inject('appUrl'));
const env = loadEnv({ DATABASE_URL: inject('appUrl'), OTP_MODE: 'demo', PAYMENT_MODE: 'demo', OTP_SECRET: 'x'.repeat(32), COOKIE_SECURE: 'true' });
const app = await buildApp({ env, db: appDb.db, loginLimit: 1000, orderLimit: 1000 });
const allDay = Array.from({ length: 7 }, () => [{ from: '00:00', to: '00:00' }]);

async function call<T = any>(host: string, cookie: string, method: 'GET' | 'POST', url: string, payload?: object) {
  const res = await app.inject({ method, url: `/api${url}`, headers: { host, cookie }, ...(payload && { payload }) });
  return { status: res.statusCode, body: (res.headers['content-type']?.includes('json') ? res.json() : res.body) as T };
}
const cookieOf = (res: { cookies: { name: string; value: string }[] }) => res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
async function staffCookie(host: string, role: StaffRole) {
  return cookieOf(await app.inject({ method: 'POST', url: '/api/admin/auth/login', headers: { host }, payload: { email: `${role}@${host}`, password: 'pw' } }));
}
async function guestCookie(host: string, phone: string) {
  await call(host, '', 'POST', '/guest/auth/otp', { phone });
  return cookieOf(await app.inject({ method: 'POST', url: '/api/guest/auth/verify', headers: { host }, payload: { phone, code: '123456', locale: 'de' } }));
}

const staff = {} as Record<StaffRole, string>;
let otherOwner: string; let guest: string; let stranger: string; let idA: string;
let soup: MenuItem; let pizza: MenuItem; let tableCode: string; let categoryId: string;
const small = randomUUID(); const large = randomUUID(); const cheese = randomUUID();

const item = (over: object = {}) => ({ categoryId, name: { de: 'Suppe' }, description: {}, priceCents: 650, vatRate: 7, ...over });
const line = (over: object = {}) => ({ itemId: soup.id, quantity: 1, optionIds: [], ...over });
const orderBody = (over: object = {}) => ({ key: randomUUID(), name: 'Mia', type: 'pickup', payment: 'counter', totalCents: 650, lines: [line()], ...over });
const place = (over: object = {}, cookie = guest) => call<Order>(A, cookie, 'POST', '/guest/orders', orderBody(over));
const move = (id: string, status: string, cookie = staff.owner, extra: object = {}) => call<StaffOrder>(A, cookie, 'POST', `/admin/orders/${id}/status`, { status, ...extra });

beforeAll(async () => {
  for (const [slug, host] of [['order-a', A], ['order-b', B]] as const) {
    const { id } = await createRestaurant(admin.db, {
      restaurant: { slug, name: slug, street: 'Weg 1', postalCode: '10115', city: 'Berlin', brandColor: '#0b5d3b', hours: allDay },
      hostnames: [host],
      staff: (['owner', 'manager', 'cashier', 'kitchen'] as const).map((role) => ({ name: role, email: `${role}@${host}`, role, password: 'pw' })),
    });
    if (host === A) idA = id;
  }
  for (const role of ['owner', 'manager', 'cashier', 'kitchen'] as const) staff[role] = await staffCookie(A, role);
  otherOwner = await staffCookie(B, 'owner');
  guest = await guestCookie(A, '+4915123456781');
  stranger = await guestCookie(A, '+4915123456782');
  categoryId = (await call(A, staff.owner, 'POST', '/admin/categories', { name: { de: 'Speisen', en: 'Food' } })).body.id;
  await call(A, staff.owner, 'POST', '/admin/items', item());
  await call(A, staff.owner, 'POST', '/admin/items', item({
    name: { de: 'Pizza' }, priceCents: 1000, vatRate: 19, depositCents: 25,
    optionGroups: [
      { id: randomUUID(), name: { de: 'Größe' }, min: 1, max: 1, options: [{ id: small, name: { de: 'Klein' }, priceCents: 0 }, { id: large, name: { de: 'Groß' }, priceCents: 300 }] },
      { id: randomUUID(), name: { de: 'Extras' }, min: 0, max: 1, options: [{ id: cheese, name: { de: 'Käse' }, priceCents: 150 }] },
    ],
  }));
  [soup, pizza] = (await call<Menu>(A, '', 'GET', '/menu')).body.categories[0]!.items as [MenuItem, MenuItem];
  await call(A, staff.owner, 'POST', '/admin/tables', { name: '4' });
  tableCode = (await call(A, staff.owner, 'GET', '/admin/tables')).body[0].code;
});
afterAll(async () => { await app.close(); await admin.pool.end(); await appDb.pool.end(); });

describe('menu', () => {
  it('shows an edit to guests, and hides empty and hidden categories', async () => {
    const { id } = (await call(A, staff.manager, 'POST', '/admin/categories', { name: { de: 'Leer' } })).body;
    const names = async () => (await call<Menu>(A, '', 'GET', '/menu')).body.categories.map((c) => c.name.de);
    expect(await names()).toEqual(['Speisen']);
    await call(A, staff.manager, 'POST', `/admin/categories/${id}`, { name: { de: 'Neu' } });
    const made = await call(A, staff.manager, 'POST', '/admin/items', item({ categoryId: id }));
    expect(await names()).toEqual(['Speisen', 'Neu']);
    expect((await call(A, staff.manager, 'POST', `/admin/categories/${id}/delete`, {})).body.error).toBe('category_not_empty');
    await call(A, staff.manager, 'POST', `/admin/items/${made.body.id}/delete`, {});
    expect((await call(A, staff.manager, 'POST', `/admin/categories/${id}/delete`, {})).status).toBe(204);
  });

  it('keeps restaurants apart', async () => {
    expect((await call<Menu>(B, '', 'GET', '/menu')).body.categories).toEqual([]);
    expect((await call(B, otherOwner, 'POST', `/admin/items/${soup.id}`, item())).status).toBe(404);
    expect((await call(B, otherOwner, 'POST', '/admin/items', item())).status).toBe(400); // the foreign key refuses it
    expect((await call(B, '', 'GET', `/tables/${tableCode}`)).status).toBe(404);
    expect((await call(B, staff.owner, 'GET', '/admin/menu')).status).toBe(401);
  });

  it('accepts real photos only', async () => {
    const send = (body: Buffer) => app.inject({ method: 'POST', url: '/api/admin/photos', headers: { host: A, cookie: staff.owner, 'content-type': 'image/png' }, payload: body });
    expect((await send(Buffer.from('<svg onload=alert(1)>'))).json()).toEqual({ error: 'invalid_photo' });
    const ok = await send(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]));
    const url = ok.json().url as string;
    expect((await app.inject({ url, headers: { host: A } })).headers['content-type']).toBe('image/png');
    expect((await app.inject({ url, headers: { host: B } })).statusCode).toBe(404);
  });
});

describe('placing an order', () => {
  it('prices options, quantity and deposit on the server', async () => {
    const res = await place({ totalCents: (1000 + 300 + 150 + 25) * 2, type: 'dine_in', tableCode, lines: [line({ itemId: pizza.id, quantity: 2, optionIds: [large, cheese], note: 'gut durch' })] });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'placed', tableName: '4', totalCents: 2950, paidCents: 0, lines: [{ unitPriceCents: 1450, depositCents: 25, note: 'gut durch' }] });
    expect(res.body).not.toHaveProperty('phone');
  });

  it('refuses a wrong total, broken options, sold-out items and unknown tables', async () => {
    expect((await place({ totalCents: 1 })).body).toEqual({ error: 'prices_changed' });
    const withOptions = (optionIds: string[]) => place({ totalCents: 1025, lines: [line({ itemId: pizza.id, optionIds })] });
    for (const bad of [[], [small, large], [randomUUID()], [small, small]]) expect((await withOptions(bad)).body).toEqual({ error: 'item_unavailable' });
    await call(A, staff.kitchen, 'POST', `/admin/items/${soup.id}/availability`, { available: false });
    expect((await place()).body).toEqual({ error: 'item_unavailable' });
    await call(A, staff.kitchen, 'POST', `/admin/items/${soup.id}/availability`, { available: true });
    expect((await place({ type: 'dine_in', tableCode: 'guess' })).body).toEqual({ error: 'table_not_found' });
    expect((await place({ lines: [line({ quantity: -1 })] })).status).toBe(400);
  });

  it('needs a login, opening hours and no pause', async () => {
    expect((await place({}, '')).status).toBe(401);
    await call(A, staff.cashier, 'POST', '/admin/settings/pause', { paused: true });
    expect((await place()).body).toEqual({ error: 'closed' });
    await call(A, staff.cashier, 'POST', '/admin/settings/pause', { paused: false });
    await admin.db.update(restaurants).set({ hours: allDay.map(() => []) }).where(eq(restaurants.id, idA));
    expect((await place()).body).toEqual({ error: 'closed' });
    await admin.db.update(restaurants).set({ hours: allDay }).where(eq(restaurants.id, idA));
  });

  it('creates one order when the same one is sent many times at once', async () => {
    const body = orderBody();
    const all = await Promise.all(Array.from({ length: 6 }, () => call<Order>(A, guest, 'POST', '/guest/orders', body)));
    expect(new Set(all.map((r) => r.body.id)).size).toBe(1);
    expect((await call(A, stranger, 'POST', '/guest/orders', body)).status).toBe(409);
  });

  it('numbers orders without gaps or duplicates under load', async () => {
    const all = await Promise.all(Array.from({ length: 8 }, () => place()));
    const numbers = all.map((r) => r.body.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 8 }, (_, i) => numbers[0]! + i));
  });

  it('shows an order only to its own guest', async () => {
    const { id } = (await place()).body;
    expect((await call(A, guest, 'GET', `/guest/orders/${id}`)).status).toBe(200);
    expect((await call(A, stranger, 'GET', `/guest/orders/${id}`)).status).toBe(404);
    expect((await call(A, stranger, 'POST', `/guest/orders/${id}/cancel`, {})).status).toBe(404);
    expect((await call(A, stranger, 'GET', '/guest/orders')).body).toEqual([]);
    expect((await call(B, otherOwner, 'GET', `/admin/orders/${id}`)).status).toBe(404);
  });
});

describe('running an order', () => {
  it('goes from guest to completed, paid at the counter, with messages', async () => {
    const { id } = (await place()).body;
    expect((await call<StaffOrder[]>(A, staff.kitchen, 'GET', '/admin/orders/active')).body.some((o) => o.id === id)).toBe(true);
    expect((await move(id, 'ready')).body).toEqual({ error: 'order_changed' });
    expect((await move(id, 'accepted', staff.kitchen, { minutes: 15 })).body.readyAt).toBeTruthy();
    expect((await call(A, guest, 'POST', `/guest/orders/${id}/cancel`, {})).body).toEqual({ error: 'order_changed' });
    await move(id, 'preparing', staff.kitchen);
    await move(id, 'ready', staff.kitchen);
    expect((await move(id, 'completed')).body).toEqual({ error: 'payment_required' });
    expect((await call(A, staff.kitchen, 'POST', `/admin/orders/${id}/payment`, { method: 'cash' })).status).toBe(403);
    expect((await call(A, staff.cashier, 'POST', `/admin/orders/${id}/payment`, { method: 'cash' })).body.paidCents).toBe(650);
    expect((await call(A, staff.cashier, 'POST', `/admin/orders/${id}/payment`, { method: 'cash' })).status).toBe(409);
    const done = (await move(id, 'completed')).body;
    expect(done.events.map((e) => e.status)).toEqual(['placed', 'accepted', 'preparing', 'ready', 'completed']);
    const sent = await admin.db.select().from(messages).where(eq(messages.orderId, id));
    expect(sent.map((m) => m.event).sort()).toEqual(['accepted', 'ready']);
    expect(sent[0]!.body).not.toMatch(/[{}]/);
  });

  it('lets only one of two people take the payment', async () => {
    const { id } = (await place()).body;
    const all = await Promise.all(Array.from({ length: 5 }, () => call(A, staff.cashier, 'POST', `/admin/orders/${id}/payment`, { method: 'card' })));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it('hides an online order from staff until it is paid', async () => {
    const { id, status } = (await place({ payment: 'online' })).body;
    expect(status).toBe('awaiting_payment');
    const onBoard = async () => (await call<StaffOrder[]>(A, staff.owner, 'GET', '/admin/orders/active')).body.some((o) => o.id === id);
    expect(await onBoard()).toBe(false);
    expect((await move(id, 'placed')).status).toBe(404);
    expect((await call(A, guest, 'POST', `/guest/orders/${id}/demo-pay`, { succeed: false })).status).toBe(402);
    expect((await call(A, guest, 'POST', `/guest/orders/${id}/demo-pay`, { succeed: true })).body).toMatchObject({ status: 'placed', paidCents: 650 });
    expect((await call(A, guest, 'POST', `/guest/orders/${id}/demo-pay`, { succeed: true })).status).toBe(409);
    expect(await onBoard()).toBe(true);
  });

  it('refunds a paid order that is rejected, and needs a reason', async () => {
    const { id } = (await place({ payment: 'online' })).body;
    await call(A, guest, 'POST', `/guest/orders/${id}/demo-pay`, { succeed: true });
    expect((await move(id, 'rejected')).status).toBe(400);
    expect((await move(id, 'rejected', staff.kitchen, { reason: 'x' })).status).toBe(403);
    expect((await move(id, 'rejected', staff.cashier, { reason: 'Ofen kaputt' })).body).toMatchObject({ status: 'rejected', refundedCents: 650, reason: 'Ofen kaputt' });
  });

  it('never refunds more than was paid', async () => {
    const { id } = (await place()).body;
    const refund = (amountCents: number, cookie = staff.manager) => call<StaffOrder>(A, cookie, 'POST', `/admin/orders/${id}/refund`, { amountCents, reason: 'kalt' });
    expect((await refund(1)).body).toEqual({ error: 'invalid_amount' });
    await call(A, staff.cashier, 'POST', `/admin/orders/${id}/payment`, { method: 'cash' });
    expect((await refund(100, staff.cashier)).status).toBe(403);
    const all = await Promise.all([refund(400), refund(400), refund(400)]);
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await refund(250)).body.refundedCents).toBe(650);
  });

  it('takes phone and walk-in orders, already accepted', async () => {
    const res = await call<StaffOrder>(A, staff.cashier, 'POST', '/admin/orders', { key: randomUUID(), type: 'pickup', name: 'Telefon', totalCents: 650, lines: [line()] });
    expect(res.body).toMatchObject({ status: 'accepted', source: 'staff', phone: null });
  });
});

describe('office', () => {
  it('gives each role only its own areas', async () => {
    const allowed = async (role: StaffRole, url: string) => (await call(A, staff[role], 'GET', url)).status === 200;
    const range = '?from=2020-01-01&to=2020-01-02';
    expect(await allowed('kitchen', '/admin/orders')).toBe(false);
    expect(await allowed('cashier', '/admin/orders')).toBe(true);
    expect(await allowed('cashier', `/admin/reports${range}`)).toBe(false);
    expect(await allowed('cashier', '/admin/customers')).toBe(false);
    expect(await allowed('manager', `/admin/reports${range}`)).toBe(true);
    expect(await allowed('manager', '/admin/staff')).toBe(false);
    expect((await call(A, staff.kitchen, 'POST', '/admin/items', item())).status).toBe(403);
    expect((await call(A, guest.replace('guest_', 'staff_'), 'GET', '/admin/orders/active')).status).toBe(401);
  });

  it('adds up the report and the VAT', async () => {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const { body } = await call(A, staff.owner, 'GET', `/admin/reports?from=${today}&to=${today}`);
    const rows = await admin.db.select().from(orders).where(eq(orders.restaurantId, idA));
    expect(body.grossCents).toBe(rows.reduce((s, o) => s + o.paidCents, 0));
    expect(body.refundedCents).toBe(rows.reduce((s, o) => s + o.refundedCents, 0));
    expect(body.byDay).toEqual([{ day: today, grossCents: body.grossCents, orders: body.orders }]);
    expect(body.vat).toEqual([{ rate: 7, grossCents: body.grossCents, vatCents: Math.round(body.grossCents * 7 / 107) }]);
    const csv = await call<string>(A, staff.owner, 'GET', `/admin/reports/orders.csv?from=${today}&to=${today}`);
    expect(csv.body.split('\r\n').length).toBeGreaterThan(5);
  });

  it('finds orders by number, name and phone', async () => {
    const search = async (q: string) => (await call<StaffOrder[]>(A, staff.cashier, 'GET', `/admin/orders?q=${encodeURIComponent(q)}`)).body;
    expect((await search('#1')).map((o) => o.number)).toContain(1);
    expect((await search('telef'))[0]!.guestName).toBe('Telefon');
    expect((await search('0151 2345')).length).toBeGreaterThan(0);
    expect(await search('%')).toEqual([]);
  });

  it('manages staff without letting the owner lock themselves out', async () => {
    const person = { name: 'Neu', email: 'neu@x.test', role: 'cashier', password: 'long-enough-1' };
    const { id } = (await call(A, staff.owner, 'POST', '/admin/staff', person)).body;
    expect((await call(A, staff.owner, 'POST', '/admin/staff', person)).body).toEqual({ error: 'email_taken' });
    const cookie = cookieOf(await app.inject({ method: 'POST', url: '/api/admin/auth/login', headers: { host: A }, payload: person }));
    await call(A, staff.owner, 'POST', `/admin/staff/${id}`, { name: 'Neu', role: 'cashier', active: true, password: 'another-long-1' });
    expect((await call(A, cookie, 'GET', '/admin/me')).status).toBe(401);
    const list = (await call(A, staff.owner, 'GET', '/admin/staff')).body;
    expect(JSON.stringify(list)).not.toContain('asswordHash');
    const self = list.find((s: { role: string }) => s.role === 'owner');
    expect((await call(A, staff.owner, 'POST', `/admin/staff/${self.id}`, { name: 'x', role: 'kitchen', active: true })).status).toBe(403);
  });

  it('saves settings and message texts', async () => {
    const body = { name: 'Neu', street: 'S 1', postalCode: '1', city: 'B', brandColor: '#112233', defaultLocale: 'en', logoUrl: null, hours: allDay, prepMinutes: 10, imprint: 'Impressum', privacyPolicy: '' };
    expect((await call(A, staff.manager, 'POST', '/admin/settings', body)).status).toBe(403);
    expect((await call(A, staff.owner, 'POST', '/admin/settings', { ...body, logoUrl: 'https://evil.test/x.png' })).status).toBe(400);
    expect((await call(A, staff.owner, 'POST', '/admin/settings', body)).status).toBe(204);
    expect((await call(A, '', 'GET', '/restaurant')).body).toMatchObject({ name: 'Neu', imprint: 'Impressum', privacyPolicy: null });
    await call(A, staff.owner, 'POST', '/admin/messages/template', { event: 'accepted', locale: 'de', body: 'Nr {number} von {restaurant}' });
    const { id, number } = (await place()).body;
    await move(id, 'accepted');
    const [sent] = await admin.db.select().from(messages).where(and(eq(messages.orderId, id), eq(messages.event, 'accepted')));
    expect(sent!.body).toBe(`Nr ${number} von Neu`);
  });
});
