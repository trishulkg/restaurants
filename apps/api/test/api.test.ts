import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withTenant } from '../src/db/client.ts';
import { customers, otpChallenges, restaurants, staff } from '../src/db/schema.ts';
import { loadEnv } from '../src/env.ts';
import { createRestaurant } from '../src/restaurants.ts';

const A = 'a.test';
const B = 'b.test';
const PHONE = '+4915123456789';
const PHONE_READABLE = '+49 1512 3456789';
const admin = connect(inject('adminUrl'));
const appDb = connect(inject('appUrl'));
const env = loadEnv({ DATABASE_URL: inject('appUrl'), OTP_MODE: 'demo', PAYMENT_MODE: 'demo', OTP_SECRET: 'x'.repeat(32), COOKIE_SECURE: 'true' });
const app = await buildApp({ env, db: appDb.db, loginLimit: 1000 });
let idA: string;
let idB: string;

const post = (host: string, url: string, payload: object = {}, headers: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: `/api${url}`, headers: { host, ...headers }, payload });
const get = (host: string, url: string, cookie = '') => app.inject({ url: `/api${url}`, headers: { host, cookie } });
const cookieOf = (res: { cookies: { name: string; value: string }[] }) => res.cookies.map((c) => `${c.name}=${c.value}`).join('; ');

async function guestLogin(host: string, phone = PHONE) {
  await post(host, '/guest/auth/otp', { phone });
  return post(host, '/guest/auth/verify', { phone, code: '123456', locale: 'de' });
}

beforeAll(async () => {
  const make = (slug: string, hostname: string) => createRestaurant(admin.db, {
    restaurant: { slug, name: slug.toUpperCase(), street: 'Teststraße 1', postalCode: '10115', city: 'Berlin', brandColor: '#0b5d3b' },
    hostnames: [hostname],
    staff: [{ name: 'Owner', email: `Owner@${hostname}`, role: 'owner', password: `pw-${slug}` }],
  });
  idA = (await make('a', A)).id;
  idB = (await make('b', B)).id;
});
beforeEach(async () => {
  await admin.db.delete(customers).where(inArray(customers.restaurantId, [idA, idB]));
  await admin.db.delete(otpChallenges);
});
afterAll(async () => {
  await app.close();
  await admin.pool.end();
  await appDb.pool.end();
});

describe('tenancy', () => {
  it('serves the restaurant that belongs to the hostname, without internal fields', async () => {
    expect((await get(A, '/restaurant')).json()).toMatchObject({ slug: 'a', currency: 'EUR', defaultLocale: 'de' });
    expect((await get(`${B}:5173`, '/restaurant')).json().slug).toBe('b');
    expect((await get(A, '/restaurant')).json()).not.toHaveProperty('id');
  });

  it('does not serve unknown or suspended restaurants', async () => {
    expect((await get('nope.test', '/restaurant')).statusCode).toBe(404);
    await admin.db.update(restaurants).set({ status: 'suspended' }).where(eq(restaurants.id, idB));
    expect((await get(B, '/restaurant')).json()).toEqual({ error: 'restaurant_not_found' });
    await admin.db.update(restaurants).set({ status: 'active' }).where(eq(restaurants.id, idB));
  });

  it('enables row-level security on every table, and connects as a role bound by it', async () => {
    const open = await admin.db.execute(sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity`);
    expect(open.rows).toEqual([]);
    const role = await appDb.db.execute(sql`select rolsuper or rolbypassrls as bypass, (select count(*)::int from pg_tables where schemaname = 'public' and tableowner = current_user) as owned from pg_roles where rolname = current_user`);
    expect(role.rows).toEqual([{ bypass: false, owned: 0 }]);
  });

  it('hides rows from other tenants, and all rows when no tenant is set', async () => {
    await guestLogin(A);
    expect(await appDb.db.select().from(customers)).toEqual([]);
    expect(await withTenant(appDb.db, idB, (tx) => tx.select().from(customers))).toEqual([]);
    expect(await withTenant(appDb.db, idA, (tx) => tx.select().from(customers))).toHaveLength(1);
  });

  it('blocks writing, changing and deleting rows of another tenant', async () => {
    await guestLogin(B);
    await expect(withTenant(appDb.db, idA, (tx) => tx.insert(customers).values({ restaurantId: idB, phone: '+491', locale: 'de' }))).rejects.toThrow();
    expect(await withTenant(appDb.db, idA, (tx) => tx.update(customers).set({ name: 'x' }).returning())).toEqual([]);
    expect(await withTenant(appDb.db, idA, (tx) => tx.delete(customers).returning())).toEqual([]);
  });
});

describe('guest login', () => {
  it('logs in, remembers the guest and logs out', async () => {
    const res = await guestLogin(A, '0151 23456789');
    expect(res.json()).toEqual({ phone: PHONE_READABLE, name: null });
    expect(res.cookies[0]).toMatchObject({ name: 'guest_session', httpOnly: true, secure: true, sameSite: 'Lax' });
    const cookie = cookieOf(res);
    expect((await get(A, '/guest/me', cookie)).json().phone).toBe(PHONE_READABLE);
    await app.inject({ method: 'POST', url: '/api/guest/auth/logout', headers: { host: A, cookie } });
    expect((await get(A, '/guest/me', cookie)).statusCode).toBe(401);
  });

  it('does not accept a session from another restaurant or on the staff side', async () => {
    const cookie = cookieOf(await guestLogin(A));
    expect((await get(B, '/guest/me', cookie)).statusCode).toBe(401);
    expect((await get(A, '/admin/me', cookie.replace('guest_session', 'staff_session'))).statusCode).toBe(401);
  });

  it('keeps one customer per phone and restaurant', async () => {
    await guestLogin(A);
    await guestLogin(A);
    await guestLogin(B);
    expect(await admin.db.select().from(customers).where(inArray(customers.restaurantId, [idA, idB]))).toHaveLength(2);
  });

  it('needs a requested code, and a code works once', async () => {
    const body = { phone: PHONE, code: '123456', locale: 'de' };
    expect((await post(A, '/guest/auth/verify', body)).json()).toEqual({ error: 'code_expired' });
    expect((await guestLogin(A)).statusCode).toBe(200);
    expect((await post(A, '/guest/auth/verify', body)).statusCode).toBe(400);
  });

  it('locks a code after five wrong attempts, even sent in parallel', async () => {
    await post(A, '/guest/auth/otp', { phone: PHONE });
    const wrong = await Promise.all(Array.from({ length: 8 }, () => post(A, '/guest/auth/verify', { phone: PHONE, code: '000000', locale: 'de' })));
    expect(wrong.filter((r) => r.json().error === 'invalid_code')).toHaveLength(5);
    expect((await post(A, '/guest/auth/verify', { phone: PHONE, code: '123456', locale: 'de' })).json()).toEqual({ error: 'code_expired' });
  });

  it('rejects an expired code', async () => {
    await post(A, '/guest/auth/otp', { phone: PHONE });
    await admin.db.update(otpChallenges).set({ expiresAt: new Date(0) });
    expect((await post(A, '/guest/auth/verify', { phone: PHONE, code: '123456', locale: 'de' })).json()).toEqual({ error: 'code_expired' });
  });

  it('limits codes per phone, even requested in parallel', async () => {
    const all = await Promise.all(Array.from({ length: 8 }, () => post(A, '/guest/auth/otp', { phone: PHONE })));
    expect(all.filter((r) => r.statusCode === 200)).toHaveLength(5);
  });

  it('rejects an invalid phone number', async () => {
    expect((await post(A, '/guest/auth/otp', { phone: '12345' })).json()).toEqual({ error: 'invalid_phone' });
  });

  it('refuses to start in sms mode without a provider', async () => {
    await expect(buildApp({ env: { ...env, OTP_MODE: 'sms' }, db: appDb.db })).rejects.toThrow(/provider/);
  });
});

describe('staff login', () => {
  const login = (host: string, email: string, password: string) => post(host, '/admin/auth/login', { email, password });

  it('logs in and out', async () => {
    const res = await login(A, `OWNER@${A}`, 'pw-a');
    expect(res.json()).toEqual({ name: 'Owner', email: `owner@${A}`, role: 'owner' });
    const cookie = cookieOf(res);
    expect((await get(A, '/admin/me', cookie)).statusCode).toBe(200);
    expect((await get(B, '/admin/me', cookie)).statusCode).toBe(401);
    await app.inject({ method: 'POST', url: '/api/admin/auth/logout', headers: { host: A, cookie } });
    expect((await get(A, '/admin/me', cookie)).statusCode).toBe(401);
  });

  it('gives the same answer for a wrong password, unknown email, other restaurant and the demo code', async () => {
    const tries = [login(A, `owner@${A}`, 'no'), login(A, 'who@a.test', 'pw-a'), login(B, `owner@${A}`, 'pw-a'), login(A, `owner@${A}`, '123456')];
    for (const res of await Promise.all(tries)) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'invalid_login' });
    }
  });

  it('ends access as soon as a member is deactivated', async () => {
    const cookie = cookieOf(await login(A, `owner@${A}`, 'pw-a'));
    await admin.db.update(staff).set({ active: false }).where(eq(staff.restaurantId, idA));
    expect((await get(A, '/admin/me', cookie)).statusCode).toBe(401);
    await admin.db.update(staff).set({ active: true }).where(eq(staff.restaurantId, idA));
  });

  it('refuses writes that come from another site', async () => {
    const body = { email: `owner@${A}`, password: 'pw-a' };
    expect((await post(A, '/admin/auth/login', body, { origin: 'https://evil.test' })).statusCode).toBe(403);
    expect((await post(A, '/admin/auth/login', body, { origin: 'null' })).statusCode).toBe(403);
    expect((await post(A, '/admin/auth/login', body, { origin: `https://${A}` })).statusCode).toBe(200);
  });

  it('slows down password guessing', async () => {
    const limited = await buildApp({ env, db: appDb.db, loginLimit: 2 });
    const statuses = [];
    for (let i = 0; i < 3; i++) {
      const res = await limited.inject({ method: 'POST', url: '/api/admin/auth/login', headers: { host: A }, payload: { email: 'x@a.test', password: 'x' } });
      statuses.push(res.statusCode);
    }
    expect(statuses).toEqual([401, 401, 429]);
    await limited.close();
  });
});
