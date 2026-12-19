import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import type { ErrorCode, RestaurantPublic } from '@trishul/shared';
import { eq } from 'drizzle-orm';
import Fastify, { type FastifyError } from 'fastify';
import { withTenant, type Db } from './db/client.ts';
import { domains, restaurants } from './db/schema.ts';
import type { Env } from './env.ts';
import { ApiError } from './http.ts';
import { otpSender } from './otp.ts';
import { adminRoutes } from './routes/admin.ts';
import { createLive } from './live.ts';
import { guestRoutes } from './routes/guest.ts';
import { orderingRoutes } from './routes/ordering.ts';
import { staffMenuRoutes } from './routes/staff-menu.ts';
import { staffOfficeRoutes } from './routes/staff-office.ts';
import { staffOrderRoutes } from './routes/staff-orders.ts';
import { serveApps } from './static.ts';

export type Restaurant = typeof restaurants.$inferSelect;

declare module 'fastify' {
  interface FastifyRequest {
    /** The restaurant this hostname belongs to. Set before every route. */
    restaurant: Restaurant;
  }
}

interface Options {
  env: Env;
  db: Db;
  logger?: boolean;
  /** Login attempts allowed per IP address and minute. */
  loginLimit?: number;
  /** Orders allowed per IP address and minute. A whole restaurant can share one address. */
  orderLimit?: number;
  /** Also serve the built apps: guests at /, staff at /staff/. */
  serveBuiltApps?: boolean;
  /** Runs as short-lived functions behind a trusted proxy: no open connections, and the visitor's address comes from the proxy. */
  serverless?: boolean;
}

async function findRestaurant(db: Db, hostname: string): Promise<Restaurant | undefined> {
  const [domain] = await db.select().from(domains).where(eq(domains.hostname, hostname.toLowerCase()));
  if (!domain) return undefined;
  const [restaurant] = await withTenant(db, domain.restaurantId, (tx) => tx.select().from(restaurants));
  return restaurant?.status === 'active' ? restaurant : undefined;
}

export async function buildApp({ env, db, logger = false, loginLimit = 20, orderLimit = 30, serveBuiltApps = false, serverless = false }: Options) {
  const app = Fastify({ trustProxy: serverless, logger });
  const sendOtp = otpSender(env);

  app.setErrorHandler((error: FastifyError | ApiError, request, reply) => {
    let status = 500;
    let code: ErrorCode = 'server_error';
    if (error instanceof ApiError) ({ status, code } = error);
    // A reference to something that is gone, or belongs to another restaurant.
    else if ((error.cause as { code?: string } | undefined)?.code === '23503') [status, code] = [400, 'invalid_request'];
    else if (error.statusCode === 429) [status, code] = [429, 'too_many_requests'];
    else if (error.statusCode && error.statusCode < 500) [status, code] = [error.statusCode, 'invalid_request'];
    if (status >= 500) request.log.error(error);
    return reply.status(status).send({ error: code });
  });
  app.setNotFoundHandler((_request, reply) => reply.status(404).send({ error: 'not_found' satisfies ErrorCode }));

  const live = createLive(!serverless);
  app.addHook('preClose', async () => live.close());

  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.get('/healthz', async () => ({ ok: true }));

  await app.register(async (api) => {
    api.decorateRequest('restaurant', null as unknown as Restaurant);
    api.addHook('onRequest', async (request) => {
      // Cookies are sent along with requests other sites trigger, so writes must come from our own pages.
      const { origin } = request.headers;
      if (request.method !== 'GET' && origin && URL.parse(origin)?.host !== request.host) throw new ApiError(403, 'forbidden');

      const restaurant = await findRestaurant(db, request.hostname);
      if (!restaurant) throw new ApiError(404, 'restaurant_not_found');
      request.restaurant = restaurant;
    });

    api.get('/restaurant', async (request): Promise<RestaurantPublic> => {
      const { slug, name, street, postalCode, city, country, currency, timezone, defaultLocale, brandColor, logoUrl, imprint, privacyPolicy } = request.restaurant;
      return { slug, name, street, postalCode, city, country, currency, timezone, defaultLocale, brandColor, logoUrl, imprint, privacyPolicy };
    });

    const loginRateLimit = { rateLimit: { max: loginLimit, timeWindow: '1 minute' } };
    await api.register(guestRoutes({ env, db, sendOtp, loginRateLimit }), { prefix: '/guest' });
    await api.register(adminRoutes({ env, db, loginRateLimit }), { prefix: '/admin' });
    await api.register(orderingRoutes({ env, db, live, orderLimit }));
    for (const routes of [staffOrderRoutes, staffMenuRoutes, staffOfficeRoutes]) await api.register(routes({ db, live }), { prefix: '/admin' });
  }, { prefix: '/api' });

  if (serveBuiltApps) await serveApps(app);
  return app;
}
